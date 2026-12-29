import db, { ensureMissionCatalog } from '../../../config/db.js';
import { updateXpAndLevelWithClient } from '../../users/repositories/userRepository.js';

const DAILY_MISSION_LIMIT = 5;

const DAILY_MISSION_QUERY = `
  SELECT
    um.id,
    um.id AS mission_id,
    um.user_id AS usuario_id,
    um.progresso,
    um.completada,
    um.coletada_em,
    um.data_atribuida,
    m.tipo,
    m.titulo,
    m.descricao,
    m.objetivo,
    m.xp
  FROM personia2.user_missions um
  JOIN personia2.mission m ON m.id = um.mission_id
  WHERE um.user_id = $1
    AND um.data_atribuida::date = CURRENT_DATE
    AND m.ativa = TRUE
  ORDER BY m.id
  LIMIT ${DAILY_MISSION_LIMIT}
`;

function toMission(row) {
  if (!row) return null;

  return {
    ...row,
    id: Number(row.id),
    mission_id: Number(row.mission_id),
    usuario_id: Number(row.usuario_id),
    progresso: Number(row.progresso),
    objetivo: Number(row.objetivo),
    xp: Number(row.xp),
    completada: Boolean(row.completada),
    data_atribuida: new Date(row.data_atribuida).toISOString(),
    coletada_em: row.coletada_em ? new Date(row.coletada_em).toISOString() : null,
  };
}

export async function getDailyMissions(usuarioId) {
  const uid = Number(usuarioId);
  if (!Number.isInteger(uid) || uid < 1) return [];

  await ensureMissionCatalog();

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'SELECT pg_advisory_xact_lock($1::integer, hashtext(CURRENT_DATE::text))',
      [uid]
    );
    await client.query(`
      INSERT INTO personia2.user_missions (user_id, mission_id)
      SELECT $1, m.id
      FROM personia2.mission m
      WHERE m.ativa = TRUE
        AND NOT EXISTS (
          SELECT 1
          FROM personia2.user_missions um
          WHERE um.user_id = $1
            AND um.mission_id = m.id
            AND um.data_atribuida::date = CURRENT_DATE
        )
      ORDER BY m.id
      LIMIT GREATEST(
        ${DAILY_MISSION_LIMIT} - (
          SELECT COUNT(DISTINCT assigned.mission_id)
          FROM personia2.user_missions assigned
          JOIN personia2.mission active_mission
            ON active_mission.id = assigned.mission_id
            AND active_mission.ativa = TRUE
          WHERE assigned.user_id = $1
            AND assigned.data_atribuida::date = CURRENT_DATE
        ),
        0
      )
    `, [uid]);

    const result = await client.query(DAILY_MISSION_QUERY, [uid]);
    await client.query('COMMIT');
    return result.rows.map(toMission);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function incrementMissionProgress(usuarioId, missionId, incremento = 1) {
  const uid = Number(usuarioId);
  const id = Number(missionId);
  const amount = Number(incremento);
  if (!Number.isInteger(uid) || uid < 1 || !Number.isInteger(id) || id < 1 ||
      !Number.isInteger(amount) || amount < 1) return null;

  const result = await db.query(`
    UPDATE personia2.user_missions um
    SET progresso = LEAST(um.progresso + $3, m.objetivo),
        completada = LEAST(um.progresso + $3, m.objetivo) >= m.objetivo
    FROM personia2.mission m
    WHERE um.mission_id = m.id
      AND um.id = $1
      AND um.user_id = $2
      AND um.data_atribuida::date = CURRENT_DATE
      AND um.completada = FALSE
      AND m.ativa = TRUE
    RETURNING um.progresso, um.completada, m.objetivo, m.xp
  `, [id, uid, amount]);

  if (result.rows[0]) {
    const row = result.rows[0];
    return {
      completada: Boolean(row.completada),
      progresso: Number(row.progresso),
      xpGanho: row.completada ? Number(row.xp) : 0,
    };
  }

  const existing = await db.query(`
    SELECT um.progresso, um.completada
    FROM personia2.user_missions um
    JOIN personia2.mission m ON m.id = um.mission_id
    WHERE um.id = $1
      AND um.user_id = $2
      AND um.data_atribuida::date = CURRENT_DATE
      AND m.ativa = TRUE
  `, [id, uid]);
  if (!existing.rows[0]) return null;

  return {
    completada: Boolean(existing.rows[0].completada),
    progresso: Number(existing.rows[0].progresso),
    xpGanho: 0,
  };
}

export async function incrementMissionProgressByTrigger(usuarioId, trigger) {
  const result = await db.query(`
    WITH candidates AS (
      SELECT um.id, m.objetivo, m.tipo
      FROM personia2.user_missions um
      JOIN personia2.mission m ON m.id = um.mission_id
      WHERE um.user_id = $1
        AND um.data_atribuida::date = CURRENT_DATE
        AND um.completada = FALSE
        AND m.ativa = TRUE
        AND (
          m.tipo = $2
          OR ($2 = 'CHAT_MESSAGES' AND m.tipo = 'CHAT_MESSAGES_30')
        )
    ),
    updated AS (
      UPDATE personia2.user_missions um
      SET progresso = LEAST(um.progresso + 1, c.objetivo),
          completada = LEAST(um.progresso + 1, c.objetivo) >= c.objetivo
      FROM candidates c
      WHERE um.id = c.id
        AND um.completada = FALSE
      RETURNING um.id, um.progresso, um.completada
    )
    SELECT c.tipo, u.completada, u.completada AS just_completed
    FROM updated u
    JOIN candidates c ON c.id = u.id
  `, [Number(usuarioId), trigger]);

  return result.rows
    .filter((row) => row.just_completed)
    .map((row) => row.tipo);
}

export async function claimMission(usuarioId, missionId) {
  const uid = Number(usuarioId);
  const id = Number(missionId);
  if (!Number.isInteger(uid) || uid < 1 || !Number.isInteger(id) || id < 1) {
    return { error: 'Mission not found' };
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(`
      SELECT um.id, um.progresso, um.completada, um.coletada_em, um.data_atribuida,
             m.tipo, m.titulo, m.descricao, m.objetivo, m.xp
      FROM personia2.user_missions um
      JOIN personia2.mission m ON m.id = um.mission_id
      WHERE um.id = $1
        AND um.user_id = $2
        AND um.data_atribuida::date = CURRENT_DATE
        AND m.ativa = TRUE
      FOR UPDATE OF um
    `, [id, uid]);

    const mission = result.rows[0];
    if (!mission) {
      await client.query('ROLLBACK');
      return { error: 'Mission not found' };
    }
    if (!mission.completada) {
      await client.query('ROLLBACK');
      return { error: 'Mission not completed' };
    }
    if (mission.coletada_em) {
      await client.query('ROLLBACK');
      return { error: 'Already claimed' };
    }

    const updated = await updateXpAndLevelWithClient(client, uid, Number(mission.xp));
    if (!updated) {
      await client.query('ROLLBACK');
      return { error: 'Mission not found' };
    }

    const claimed = await client.query(`
      UPDATE personia2.user_missions
      SET coletada_em = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING coletada_em
    `, [id]);
    await client.query('COMMIT');

    return {
      xp_awarded: Number(mission.xp),
      updated,
      mission: toMission({ ...mission, id, mission_id: id, usuario_id: uid, coletada_em: claimed.rows[0].coletada_em }),
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
