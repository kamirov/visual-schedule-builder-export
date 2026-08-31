const test = require('node:test');
const assert = require('node:assert/strict');

const {
	associateMeetingsWithComponents,
	buildCustomDateRangeEvents
} = require('../schedule_parser.js');

test('associates alternating date ranges with LAB and TUT components in source order', () => {
	const meetings = [
		{ days: ['Wed'], startTime: '6:00 PM', endTime: '8:45 PM' },
		{
			days: ['Mon'],
			startTime: '1:15 PM',
			endTime: '4:15 PM',
			rangeDates: [{ startDate: 'Jan 17', endDate: 'Jan 23', occurrence: 2 }]
		},
		{
			days: ['Mon'],
			startTime: '1:15 PM',
			endTime: '2:45 PM',
			rangeDates: [{ startDate: 'Jan 24', endDate: 'Jan 30', occurrence: 2 }]
		}
	];
	const components = [
		{ type: 'LEC 56', location: 'Loyola - HB 130' },
		{ type: 'LAB L70', location: 'Loyola Campus' },
		{ type: 'TUT T22', location: 'Loyola Campus' }
	];

	const associated = associateMeetingsWithComponents(meetings, components);

	assert.deepEqual(associated.map(meeting => meeting.component), ['LEC', 'LAB', 'TUT']);
	assert.deepEqual(associated.map(meeting => meeting.location), [
		'Loyola - HB 130',
		'Loyola Campus',
		'Loyola Campus'
	]);
});

test('exports every alternating LAB and TUT range with its real component and time', () => {
	const courseStart = new Date('2027-01-11T00:00:00');
	const courseInfoMap = {
		'CHEM 205': {
			courseName: 'General Chemistry I',
			courseDuration: { start: courseStart, end: new Date('2027-04-12T00:00:00') },
			courseDayTime: [
				{
					component: 'LAB',
					location: 'Loyola Campus',
					days: ['Mon'],
					startTime: '1:15 PM',
					endTime: '4:15 PM',
					rangeDates: [
						{ startDate: 'Jan 17', endDate: 'Jan 23', occurrence: 2 },
						{ startDate: 'Jan 31', endDate: 'Feb 6', occurrence: 2 }
					]
				},
				{
					component: 'TUT',
					location: 'Loyola Campus',
					days: ['Mon'],
					startTime: '1:15 PM',
					endTime: '2:45 PM',
					rangeDates: [
						{ startDate: 'Jan 24', endDate: 'Jan 30', occurrence: 2 },
						{ startDate: 'Feb 7', endDate: 'Feb 13', occurrence: 2 }
					]
				}
			]
		}
	};

	const events = buildCustomDateRangeEvents(courseInfoMap);

	assert.equal(events.length, 4);
	assert.deepEqual(events.map(event => event.component), ['LAB', 'LAB', 'TUT', 'TUT']);
	assert.deepEqual(events.map(event => event.time), [
		['1:15 PM', '4:15 PM'],
		['1:15 PM', '4:15 PM'],
		['1:15 PM', '2:45 PM'],
		['1:15 PM', '2:45 PM']
	]);
	assert.ok(events.every(event => event.isCustomDateRange));
});
