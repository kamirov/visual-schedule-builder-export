const test = require('node:test');
const assert = require('node:assert/strict');

const {
	buildCalendarExport,
	createIcalCalendar,
	escapeIcalText,
	foldLine
} = require('../ical_export.js');

function event(location, summary = 'COMP 101 LEC') {
	return {
		summary,
		location,
		start: { dateTime: '2026-09-08T10:15:00', timeZone: 'America/Toronto' },
		end: { dateTime: '2026-09-08T11:30:00', timeZone: 'America/Toronto' },
		recurrence: [
			'RRULE:FREQ=WEEKLY;INTERVAL=1;UNTIL=20261207;BYDAY=TU',
			'EXDATE;TZID=America/Toronto:20261013T101500'
		]
	};
}

test('builds one Concordia calendar containing every event', () => {
	const calendar = buildCalendarExport([
		event('LOY CC-101'),
		event('Sir George Williams Campus H-820', 'PHYS 204 LAB')
	]);

	assert.equal(calendar.filename, 'Concordia.ics');
	assert.equal(calendar.eventCount, 2);
	assert.match(calendar.content, /X-WR-CALNAME:Concordia\r\n/);
	assert.equal((calendar.content.match(/BEGIN:VEVENT/g) || []).length, 2);
	assert.doesNotMatch(calendar.content, /^COLOR:/m);
});

test('serializes recurrence, exclusions, location, and Toronto local times', () => {
	const content = createIcalCalendar([event('SGW, H-820')], {
		calendarName: 'Concordia',
		now: new Date('2026-08-31T16:00:00Z')
	});

	assert.match(content, /DTSTAMP:20260831T160000Z\r\n/);
	assert.match(content, /DTSTART;TZID=America\/Toronto:20260908T101500\r\n/);
	assert.match(content, /DTEND;TZID=America\/Toronto:20260908T113000\r\n/);
	assert.match(content, /LOCATION:SGW\\, H-820\r\n/);
	assert.match(content, /RRULE:FREQ=WEEKLY;INTERVAL=1;UNTIL=20261207;BYDAY=TU\r\n/);
	assert.match(content, /EXDATE;TZID=America\/Toronto:20261013T101500\r\n/);
	assert.match(content, /BEGIN:VTIMEZONE\r\n/);
	assert.ok(content.endsWith('END:VCALENDAR\r\n'));
});

test('escapes iCalendar text and folds lines at 75 UTF-8 octets', () => {
	assert.equal(escapeIcalText('A, B; C\\D\nE'), 'A\\, B\\; C\\\\D\\nE');

	const folded = foldLine(`SUMMARY:${'é'.repeat(60)}`);
	assert.ok(folded.length > 1);
	for (const line of folded) {
		assert.ok(new TextEncoder().encode(line).length <= 75);
	}
	assert.ok(folded.slice(1).every(line => line.startsWith(' ')));
});
