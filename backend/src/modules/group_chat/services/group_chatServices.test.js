import assert from 'node:assert/strict';
import test from 'node:test';
import {
    _groupChatInternals,
    createGroupChatService,
    deleteGroupChatService,
    updateGroupChatService,
    updateGroupChatVisibilityService,
} from './group_chatServices.js';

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

test('existing character data fills missing group fields without replacing edits', () => {
    const character = _groupChatInternals.populateCharacterFromSource(
        {
            name: 'Nome editado',
            description: 'Descrição editada',
            bio: null,
            personality: 'Personalidade editada',
            backstory: null,
            rules: null,
            profile_image: 'https://storage.example/groups/copy.png',
        },
        {
            nome: 'Nome original',
            descricao: 'Descrição original',
            bio: 'Bio original',
            personalidade: 'Personalidade original',
            historia: 'História original',
            regras: 'Regras originais',
            fotoia: 'https://storage.example/Characters/original.png',
        }
    );

    assert.equal(character.name, 'Nome original');
    assert.equal(character.description, 'Descrição editada');
    assert.equal(character.bio, 'Bio original');
    assert.equal(character.personality, 'Personalidade editada');
    assert.equal(character.backstory, 'História original');
    assert.equal(character.rules, 'Regras originais');
    assert.equal(character.profile_image, 'https://storage.example/groups/copy.png');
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

test('group management rejects invalid identifiers before accessing persistence', async () => {
    await assert.rejects(
        updateGroupChatService('invalid', {}, 1),
        (error) => error.status === 400
    );
    await assert.rejects(
        deleteGroupChatService(0, 1),
        (error) => error.status === 400
    );
});

test('group visibility changes require a boolean value', async () => {
    await assert.rejects(
        updateGroupChatVisibilityService(1, 'false', 1),
        (error) => error.status === 400
    );
});
