import assert from 'node:assert/strict';
import test from 'node:test';
import { _groupChatInternals, createGroupChatService } from './group_chatServices.js';

const characters = [
    {
        name: 'Lúna',
        description: 'Exploradora de ruínas antigas.',
        bio: 'Viaja em busca de conhecimento.',
        personality: 'Curiosa e corajosa.',
        backstory: 'Cresceu entre arqueólogos.',
        rules: 'Não abandona alguém para trás.',
    },
    {
        name: 'Theo',
        description: 'Estrategista do grupo.',
        bio: 'Prefere planejar antes de agir.',
        personality: 'Calmo e analítico.',
        backstory: 'Foi criado em uma cidade mercante.',
        rules: 'Evita decisões precipitadas.',
    },
];

test('group prompt defines the available cast and context-aware turn taking', () => {
    const prompt = _groupChatInternals.createGroupPrompt({
        name_group: 'Aventura',
        describe_group: 'Uma viagem pelo desconhecido',
        style_group: 'narrativo',
        tags_group: ['fantasia'],
        personagens: characters,
    });

    assert.match(prompt, /Nome exato: Lúna/);
    assert.match(prompt, /Nome exato: Theo/);
    assert.match(prompt, /Descrição: Exploradora de ruínas antigas/);
    assert.match(prompt, /Personalidade: Curiosa e corajosa/);
    assert.match(prompt, /História \/ Backstory: Cresceu entre arqueólogos/);
    assert.match(prompt, /Regras específicas: Não abandona alguém para trás/);
    assert.match(prompt, /não use sempre o primeiro personagem/);
    assert.match(prompt, /conversar entre si/);
    assert.match(prompt, /continuidade/);
});

test('group replies are attributed only to configured characters', () => {
    const replies = _groupChatInternals.parseGroupReplies(
        '[luna]: Vamos explorar. || [Theo]: Vamos com cuidado.',
        characters
    );

    assert.deepEqual(replies, [
        { senderName: 'Lúna', content: 'Vamos explorar.' },
        { senderName: 'Theo', content: 'Vamos com cuidado.' },
    ]);
});

test('repeated replies by one character are combined and unknown speakers are ignored', () => {
    const replies = _groupChatInternals.parseGroupReplies(
        '[Lúna]: Primeiro comentário. || [Visitante]: Fala ignorada. || [Luna]: Segunda fala.',
        characters
    );

    assert.deepEqual(replies, [
        { senderName: 'Lúna', content: 'Primeiro comentário.\nSegunda fala.' },
    ]);
});

test('unattributed replies are rejected instead of being assigned to the first character', () => {
    assert.throws(
        () => _groupChatInternals.parseGroupReplies('Uma fala sem personagem.', characters),
        /não identificou uma fala válida/
    );
});

test('group character summaries accept valid JSON and enforce group field lengths', () => {
    const summary = _groupChatInternals.parseGroupCharacterSummary(
        `\`\`\`json\n${JSON.stringify({
            description: 'D'.repeat(350),
            bio: 'B'.repeat(550),
            personality: 'P'.repeat(550),
            backstory: 'H'.repeat(1050),
            rules: 'R'.repeat(550),
        })}\n\`\`\``
    );

    assert.equal(summary.description.length, 300);
    assert.equal(summary.bio.length, 500);
    assert.equal(summary.personality.length, 500);
    assert.equal(summary.backstory.length, 1000);
    assert.equal(summary.rules.length, 500);
});

test('invalid or incomplete group character summaries are rejected', () => {
    assert.throws(
        () => _groupChatInternals.parseGroupCharacterSummary('Não consegui resumir.'),
        /resumo válido/
    );
    assert.throws(
        () => _groupChatInternals.parseGroupCharacterSummary('{"personality":"Curiosa"}'),
        /resumo incompleto/
    );
});

test('group creation rejects more than three characters', async () => {
    await assert.rejects(
        createGroupChatService({
            name_group: 'Grupo',
            personagens: [
                { name: 'Um' },
                { name: 'Dois' },
                { name: 'Três' },
                { name: 'Quatro' },
            ],
        }, 1),
        /O grupo precisa ter de 1 a 3 personagens/
    );
});

test('group creation requires privacy to be a boolean when supplied', async () => {
    await assert.rejects(
        createGroupChatService({
            name_group: 'Grupo',
            is_private: 'false',
            personagens: [{ name: 'Luna' }],
        }, 1),
        /A privacidade do grupo deve ser privada ou pública/
    );
});
