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
        gender: 'Feminino',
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

    assert.match(prompt, /Exact name: Lúna/);
    assert.match(prompt, /Gender: Feminino/);
    assert.match(prompt, /Exact name: Theo/);
    assert.match(prompt, /Description: Exploradora de ruínas antigas/);
    assert.match(prompt, /Personality: Curiosa e corajosa/);
    assert.match(prompt, /Backstory: Cresceu entre arqueólogos/);
    assert.match(prompt, /Specific rules: Não abandona alguém para trás/);
    assert.match(prompt, /do not always use the first character/);
    assert.match(prompt, /talk to one another/);
    assert.match(prompt, /continuity/);
});

test('group prompt requests character-to-character dialogue only on exchange turns', () => {
    const group = { name_group: 'Aventura', personagens: characters };
    const exchangePrompt = _groupChatInternals.createGroupPrompt(group, true);
    const directPrompt = _groupChatInternals.createGroupPrompt(group, false);

    assert.match(exchangePrompt, /two different characters/);
    assert.match(exchangePrompt, /directly reacts to or answers the first character/);
    assert.match(directPrompt, /do not make the characters converse with one another/);
});

test('character exchanges are occasional and require at least two characters', () => {
    const shouldExchange = _groupChatInternals.shouldStartCharacterExchange;

    assert.equal(shouldExchange(2, () => 0.29), true);
    assert.equal(shouldExchange(2, () => 0.3), false);
    assert.equal(shouldExchange(1, () => {
        throw new Error('Random selection is unnecessary for a single character.');
    }), false);
});

test('character replies link to the previous character only during an exchange', () => {
    const getReplyToId = _groupChatInternals.getCharacterReplyToId;

    assert.equal(getReplyToId(true, 0, 20, 10), 10);
    assert.equal(getReplyToId(true, 1, 20, 10), 20);
    assert.equal(getReplyToId(false, 1, 20, 10), 10);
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

test('inline speaker tags are split into separate character replies', () => {
    const replies = _groupChatInternals.parseGroupReplies(
        '[Lúna]: Bem-vinda ao clube. [Theo]: Pior que é verdade.',
        characters
    );

    assert.deepEqual(replies, [
        { senderName: 'Lúna', content: 'Bem-vinda ao clube.' },
        { senderName: 'Theo', content: 'Pior que é verdade.' },
    ]);
});

test('unattributed replies are rejected instead of being assigned to the first character', () => {
    assert.throws(
        () => _groupChatInternals.parseGroupReplies('Uma fala sem personagem.', characters),
        /did not identify a valid line/
    );
});

test('existing character data fills missing group fields without replacing edits', () => {
    const character = _groupChatInternals.populateCharacterFromSource(
        {
            name: 'Nome editado',
            gender: null,
            description: 'Descrição editada',
            bio: null,
            personality: 'Personalidade editada',
            backstory: null,
            rules: null,
            profile_image: 'https://storage.example/groups/copy.png',
        },
        {
            nome: 'Nome original',
            genero: 'Feminino',
            descricao: 'Descrição original',
            bio: 'Bio original',
            personalidade: 'Personalidade original',
            historia: 'História original',
            regras: 'Regras originais',
            fotoia: 'https://storage.example/Characters/original.png',
        }
    );

    assert.equal(character.name, 'Nome original');
    assert.equal(character.gender, 'Feminino');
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
        /The group must have between 1 and 3 characters/
    );
});

test('group creation requires privacy to be a boolean when supplied', async () => {
    await assert.rejects(
        createGroupChatService({
            name_group: 'Grupo',
            is_private: 'false',
            personagens: [{ name: 'Luna' }],
        }, 1),
        /Group privacy must be private or public/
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

test('group identifiers accept numeric IDs and 21-character public IDs', () => {
    assert.equal(
        _groupChatInternals.normalizeGroupIdentifier('2'),
        '2'
    );
    assert.equal(
        _groupChatInternals.normalizeGroupIdentifier('abcdefghijklmnopqrstu'),
        'abcdefghijklmnopqrstu'
    );
    assert.throws(
        () => _groupChatInternals.normalizeGroupIdentifier('invalid'),
        /Invalid group ID/
    );
});

test('group visibility changes require a boolean value', async () => {
    await assert.rejects(
        updateGroupChatVisibilityService(1, 'false', 1),
        (error) => error.status === 400
    );
});
