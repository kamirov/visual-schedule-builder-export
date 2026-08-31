const test = require('node:test');
const assert = require('node:assert/strict');

const {
	CALENDAR_API_ROOT,
	createCalendar,
	exportEventsToNewCalendar,
	getOAuthSetupError,
	isOAuthClientConfigured
} = require('../background.js');

function jsonResponse(body, status = 200) {
	return {
		ok: status >= 200 && status < 300,
		status,
		json: async () => body,
		text: async () => JSON.stringify(body)
	};
}

test('recognizes configured Google OAuth client IDs and rejects placeholders', () => {
	assert.equal(isOAuthClientConfigured('123-example.apps.googleusercontent.com'), true);
	assert.equal(isOAuthClientConfigured('your-client-id'), false);
	assert.equal(isOAuthClientConfigured('client_id'), false);
	assert.equal(isOAuthClientConfigured(''), false);
	assert.equal(isOAuthClientConfigured(undefined), false);
});

test('OAuth setup errors identify the exact extension ID without exposing a client ID', () => {
	const message = getOAuthSetupError('abcdefghijklmnop', 'The user did not approve access.');

	assert.match(message, /application type is "Chrome Extension"/);
	assert.match(message, /Item ID is exactly abcdefghijklmnop/);
	assert.match(message, /The user did not approve access/);
	assert.doesNotMatch(message, /apps\.googleusercontent\.com/);
});

test('creates the calendar before inserting every event into its returned ID', async () => {
	const calls = [];
	const events = [{ summary: 'COMP 101 LEC' }, { summary: 'COMP 101 LAB' }];
	const fetchMock = async (url, options) => {
		calls.push({ url, options });
		return calls.length === 1
			? jsonResponse({ id: 'new/calendar@example.com' })
			: jsonResponse({ id: `event-${calls.length - 1}` });
	};

	const result = await exportEventsToNewCalendar('token', events, 'Concordia', fetchMock);

	assert.deepEqual(result, {
		calendarId: 'new/calendar@example.com',
		created: 2,
		total: 2
	});
	assert.equal(calls[0].url, `${CALENDAR_API_ROOT}/calendars`);
	assert.deepEqual(JSON.parse(calls[0].options.body), {
		summary: 'Concordia',
		timeZone: 'America/Toronto'
	});
	assert.equal(
		calls[1].url,
		`${CALENDAR_API_ROOT}/calendars/new%2Fcalendar%40example.com/events`
	);
	assert.equal(calls[2].url, calls[1].url);
	assert.deepEqual(JSON.parse(calls[1].options.body), events[0]);
	assert.deepEqual(JSON.parse(calls[2].options.body), events[1]);
});

test('does not insert events when calendar creation fails', async () => {
	let requestCount = 0;
	const fetchMock = async () => {
		requestCount++;
		return jsonResponse({ error: 'denied' }, 403);
	};

	await assert.rejects(
		createCalendar('token', 'Concordia', fetchMock),
		/Google Calendar returned 403/
	);
	assert.equal(requestCount, 1);
});

test('continues after an event failure and returns an accurate partial count', async () => {
	let requestCount = 0;
	const fetchMock = async () => {
		requestCount++;
		if (requestCount === 1) return jsonResponse({ id: 'calendar-id' });
		if (requestCount === 2) return jsonResponse({ error: 'bad event' }, 400);
		return jsonResponse({ id: 'event-2' });
	};

	const originalConsoleError = console.error;
	console.error = () => {};
	try {
		const result = await exportEventsToNewCalendar(
			'token',
			[{ summary: 'bad' }, { summary: 'good' }],
			'Concordia',
			fetchMock
		);

		assert.deepEqual(result, {
			calendarId: 'calendar-id',
			created: 1,
			total: 2
		});
		assert.equal(requestCount, 3);
	} finally {
		console.error = originalConsoleError;
	}
});
