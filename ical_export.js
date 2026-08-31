(function exposeIcalExport(root) {
	const TIME_ZONE = 'America/Toronto';
	const textEncoder = new TextEncoder();

	const TIME_ZONE_LINES = [
		'BEGIN:VTIMEZONE',
		`TZID:${TIME_ZONE}`,
		`X-LIC-LOCATION:${TIME_ZONE}`,
		'BEGIN:DAYLIGHT',
		'TZOFFSETFROM:-0500',
		'TZOFFSETTO:-0400',
		'TZNAME:EDT',
		'DTSTART:19700308T020000',
		'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU',
		'END:DAYLIGHT',
		'BEGIN:STANDARD',
		'TZOFFSETFROM:-0400',
		'TZOFFSETTO:-0500',
		'TZNAME:EST',
		'DTSTART:19701101T020000',
		'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU',
		'END:STANDARD',
		'END:VTIMEZONE'
	];

	function escapeIcalText(value) {
		return String(value || '')
			.replace(/\\/g, '\\\\')
			.replace(/\r?\n/g, '\\n')
			.replace(/;/g, '\\;')
			.replace(/,/g, '\\,');
	}

	function formatLocalDateTime(value) {
		const match = String(value || '').match(
			/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/
		);
		if (!match) throw new Error(`Invalid local date-time: ${value}`);
		return match.slice(1).join('').replace(/^(\d{8})(\d{6})$/, '$1T$2');
	}

	function formatUtcDateTime(date) {
		return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
	}

	function foldLine(line) {
		const folded = [];
		let current = '';

		for (const character of line) {
			if (current && textEncoder.encode(current + character).length > 75) {
				folded.push(current);
				current = ` ${character}`;
			} else {
				current += character;
			}
		}

		folded.push(current);
		return folded;
	}

	function createEventLines(event, index, calendarName, timestamp) {
		const start = formatLocalDateTime(event.start?.dateTime);
		const end = formatLocalDateTime(event.end?.dateTime);
		const uidName = calendarName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
		const lines = [
			'BEGIN:VEVENT',
			`UID:${uidName}-${start}-${index}@visual-schedule-builder-export`,
			`DTSTAMP:${timestamp}`,
			`DTSTART;TZID=${TIME_ZONE}:${start}`,
			`DTEND;TZID=${TIME_ZONE}:${end}`,
			`SUMMARY:${escapeIcalText(event.summary)}`
		];

		if (event.location) {
			lines.push(`LOCATION:${escapeIcalText(event.location)}`);
		}

		for (const recurrenceLine of event.recurrence || []) {
			lines.push(recurrenceLine);
		}

		lines.push('END:VEVENT');
		return lines;
	}

	function createIcalCalendar(events, options) {
		const { calendarName, now = new Date() } = options;
		const timestamp = formatUtcDateTime(now);
		const lines = [
			'BEGIN:VCALENDAR',
			'VERSION:2.0',
			'PRODID:-//Visual Schedule Builder Export//Concordia Schedule//EN',
			'CALSCALE:GREGORIAN',
			'METHOD:PUBLISH',
			`X-WR-CALNAME:${escapeIcalText(calendarName)}`,
			`X-WR-TIMEZONE:${TIME_ZONE}`,
			...TIME_ZONE_LINES
		];

		events.forEach((event, index) => {
			lines.push(...createEventLines(event, index, calendarName, timestamp));
		});

		lines.push('END:VCALENDAR');
		return lines.flatMap(foldLine).join('\r\n') + '\r\n';
	}

	function buildCalendarExport(events) {
		const definition = {
			calendarName: 'Concordia',
			filename: 'Concordia.ics'
		};

		return {
			...definition,
			eventCount: events.length,
			content: createIcalCalendar(events, definition)
		};
	}

	const api = {
		TIME_ZONE,
		buildCalendarExport,
		createIcalCalendar,
		escapeIcalText,
		foldLine,
		formatLocalDateTime
	};

	root.VisualScheduleIcalExport = api;

	if (typeof module !== 'undefined' && module.exports) {
		module.exports = api;
	}
})(typeof globalThis !== 'undefined' ? globalThis : this);
