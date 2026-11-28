import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  SYSTEM_FAQS,
  processChat,
  processChatStream,
  streamTextChunks,
  isOutOfScopeQuery,
  OUT_OF_SCOPE_RESPONSE
} from '../src/services/ollamaService.js';

describe('Chat & Ollama Service Tests', () => {
  it('SYSTEM_FAQS contains required core topics', () => {
    assert(Array.isArray(SYSTEM_FAQS));
    assert(SYSTEM_FAQS.length >= 8);

    const topics = SYSTEM_FAQS.map(f => f.topic);
    assert(topics.includes('overview'));
    assert(topics.includes('lists'));
    assert(topics.includes('notes'));
    assert(topics.includes('journal'));
    assert(topics.includes('crm'));
    assert(topics.includes('privacy'));
    assert(topics.includes('sessions'));
  });

  it('correctly isolates access boundaries for standard users', async () => {
    const standardUser = {
      _id: '67b300000000000000000001',
      username: 'standard.user',
      name: 'Standard User',
      role: 'member',
      crm: false
    };

    // Asking for CRM when not permitted
    const res = await processChat({
      user: standardUser,
      messages: [{ role: 'user', content: 'Show me CRM members and expiring renewals' }]
    });

    assert(res.message);
    assert.strictEqual(res.userAccess.crmAccess, false);
    assert.strictEqual(res.userAccess.adminAccess, false);
    // Should contain access notice or refusal
    assert(res.message.content.includes('permission') || res.message.content.includes('Access Notice') || res.message.content.includes('CRM'));
  });

  it('answers FAQ questions accurately', async () => {
    const user = {
      _id: '67b300000000000000000002',
      username: 'faq.user',
      name: 'FAQ User',
      role: 'member',
      crm: false
    };

    const res = await processChat({
      user,
      messages: [{ role: 'user', content: 'What is DPDP Act 2023 compliance and privacy policy?' }]
    });

    assert(res.message);
    assert(res.message.content.includes('DPDP') || res.message.content.includes('Digital Personal Data Protection'));
  });

  it('handles casual greetings naturally without returning JSON or raw function call syntax', async () => {
    const user = {
      _id: '67b300000000000000000003',
      username: 'greeting.user',
      name: 'Greeting User',
      role: 'member',
      crm: false
    };

    const greetings = ['Hii', 'Hello', 'hey there', 'Good morning', 'hola!'];
    for (const g of greetings) {
      const res = await processChat({
        user,
        messages: [{ role: 'user', content: g }]
      });

      assert(res.message && res.message.content, `Expected response for "${g}"`);
      // Must not leak JSON function calls
      assert(!res.message.content.includes('{"name"'), `Should not contain raw function JSON for "${g}"`);
      assert(!res.message.content.includes('"parameters"'), `Should not contain parameters JSON for "${g}"`);
      // Should contain greeting tone
      assert(/hello|hi|welcome|help|assist/i.test(res.message.content), `Should contain greeting words for "${g}"`);
    }
  });

  it('streamTextChunks splits text into tokens and respects abort', async () => {
    const text = 'Hello world this is a test';
    const tokens = [];
    await streamTextChunks(text, (t) => tokens.push(t), { delayMs: 1 });
    assert.strictEqual(tokens.join(''), text);
    assert(tokens.length >= 5);

    // Abort test
    const abortTokens = [];
    let count = 0;
    await streamTextChunks(text, (t) => {
      abortTokens.push(t);
      count++;
    }, { isAborted: () => count >= 2, delayMs: 1 });
    assert(abortTokens.length <= 3);
  });

  it('processChatStream streams greeting tokens without leaking JSON', async () => {
    const user = {
      _id: '67b300000000000000000004',
      username: 'stream.user',
      name: 'Stream User',
      role: 'member',
      crm: false
    };

    let startMeta = null;
    const tokens = [];

    await processChatStream({
      user,
      messages: [{ role: 'user', content: 'Hii' }],
      onStart: (meta) => { startMeta = meta; },
      onToken: (tok) => { tokens.push(tok); }
    });

    assert(startMeta !== null);
    assert(tokens.length > 0);
    const fullText = tokens.join('');
    assert(!fullText.includes('{"name"'));
    assert(!fullText.includes('"parameters"'));
    assert(/hello|hi|welcome|help|assist/i.test(fullText));
  });

  it('processChatStream streams answers for tasks & data queries', async () => {
    const user = {
      _id: '67b300000000000000000005',
      username: 'task.stream.user',
      name: 'Task Streamer',
      role: 'member',
      crm: false
    };

    let startMeta = null;
    const tokens = [];

    await processChatStream({
      user,
      messages: [{ role: 'user', content: 'What are my pending tasks?' }],
      onStart: (meta) => { startMeta = meta; },
      onToken: (tok) => { tokens.push(tok); }
    });

    assert(startMeta);
    assert(tokens.length > 0);
    const fullText = tokens.join('');
    assert(fullText.length > 10);
    assert(!fullText.includes('{"name"'));
  });

  it('isOutOfScopeQuery correctly identifies software questions vs out-of-scope trivia', () => {
    // Out of scope (should return true)
    assert.strictEqual(isOutOfScopeQuery('Capital of india?'), true);
    assert.strictEqual(isOutOfScopeQuery('What is the capital of France?'), true);
    assert.strictEqual(isOutOfScopeQuery('Who is the president of USA?'), true);
    assert.strictEqual(isOutOfScopeQuery('Who is Narendra Modi?'), true);
    assert.strictEqual(isOutOfScopeQuery('Where is Paris?'), true);
    assert.strictEqual(isOutOfScopeQuery('When did World War 2 end?'), true);
    assert.strictEqual(isOutOfScopeQuery('Tell me a joke'), true);
    assert.strictEqual(isOutOfScopeQuery('Write a python script for quicksort'), true);
    assert.strictEqual(isOutOfScopeQuery('Recipe for pasta'), true);
    assert.strictEqual(isOutOfScopeQuery('Weather today in Mumbai'), true);

    // In-scope (should return false)
    assert.strictEqual(isOutOfScopeQuery('How many tasks pending of Khushi?'), false);
    assert.strictEqual(isOutOfScopeQuery('Show me the list Khushi'), false);
    assert.strictEqual(isOutOfScopeQuery('What are my pending tasks?'), false);
    assert.strictEqual(isOutOfScopeQuery('Summarize my recent notes'), false);
    assert.strictEqual(isOutOfScopeQuery('How does Ink sketch drawing work?'), false);
    assert.strictEqual(isOutOfScopeQuery('What is DPDP Act 2023 compliance?'), false);
    assert.strictEqual(isOutOfScopeQuery('Hii'), false);
    assert.strictEqual(isOutOfScopeQuery('Who are you?'), false);
  });

  it('rejects out-of-scope questions like "Capital of india?" with polite software restriction notice', async () => {
    const user = {
      _id: '67b300000000000000000006',
      username: 'trivia.tester',
      name: 'Trivia Tester',
      role: 'member',
      crm: false
    };

    const res = await processChat({
      user,
      messages: [{ role: 'user', content: 'Capital of india?' }]
    });

    assert(res.message);
    // Must NOT answer with New Delhi
    assert(!res.message.content.includes('New Delhi'));
    // Must explain it is restricted to MyDeepwork
    assert(res.message.content.includes('MyDeepwork'));
    assert(res.message.content.includes('Tasks') || res.message.content.includes('tasks'));
  });

  it('streams refusal for out-of-scope questions via processChatStream', async () => {
    const user = {
      _id: '67b300000000000000000007',
      username: 'stream.trivia',
      name: 'Stream Trivia',
      role: 'member',
      crm: false
    };

    const tokens = [];
    let startMeta = null;

    await processChatStream({
      user,
      messages: [{ role: 'user', content: 'Who is the president of USA?' }],
      onStart: (meta) => { startMeta = meta; },
      onToken: (tok) => { tokens.push(tok); }
    });

    assert(startMeta);
    const fullText = tokens.join('');
    assert(fullText.includes('MyDeepwork'));
    assert(!fullText.includes('Joe Biden') && !fullText.includes('Donald Trump'));
  });

  it('correctly handles current date queries via processChat', async () => {
    const user = {
      _id: '67b300000000000000000008',
      username: 'date.user',
      name: 'Date User',
      role: 'member',
      crm: false
    };

    const res = await processChat({
      user,
      messages: [{ role: 'user', content: 'What is today date?' }]
    });

    assert(res.message);
    const currentYear = new Date().getFullYear();
    assert(res.message.content.includes(String(currentYear)));
    assert(res.message.content.includes('Current Date') || res.message.content.includes('Today'));
  });

  it('recognizes birthday and CRM DOB queries as in-scope', async () => {
    assert.strictEqual(isOutOfScopeQuery('How many birthday tommorow of CRM Members?'), false);
    assert.strictEqual(isOutOfScopeQuery('Fetch the DOB of the persons from CRM'), false);
    assert.strictEqual(isOutOfScopeQuery('Who has a birthday today?'), false);
    assert.strictEqual(isOutOfScopeQuery('Upcoming birthdays this month'), false);
  });

  it('answers CRM birthday questions with accurate structure and permission enforcement', async () => {
    // 1. Without CRM access
    const userNoCrm = {
      _id: '67b300000000000000000009',
      username: 'nocrm.user',
      name: 'No CRM',
      role: 'member',
      crm: false
    };

    const resNoCrm = await processChat({
      user: userNoCrm,
      messages: [{ role: 'user', content: 'How many birthday tommorow of CRM Members?' }]
    });
    assert(resNoCrm.message.content.includes('permission') || resNoCrm.message.content.includes('Access Notice'));

    // 2. With CRM access
    const userWithCrm = {
      _id: '67b300000000000000000010',
      username: 'crm.user',
      name: 'CRM User',
      role: 'member',
      crm: true
    };

    const resWithCrm = await processChat({
      user: userWithCrm,
      messages: [{ role: 'user', content: 'How many birthday tommorow of CRM Members?' }]
    });
    assert(resWithCrm.message);
    // Should answer about birthdays tomorrow
    assert(resWithCrm.message.content.includes('birthday') || resWithCrm.message.content.includes('tomorrow'));
  });
});
