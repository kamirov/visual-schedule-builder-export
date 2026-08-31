(function exposeScheduleParser(root) {
	function getComponentCode(componentType) {
		return componentType ? componentType.split(/\s+/)[0] : '';
	}

	function associateMeetingsWithComponents(meetings, components) {
		return meetings.map((meeting, index) => ({
			...meeting,
			component: getComponentCode(components[index]?.type),
			location: components[index]?.location || ''
		}));
	}

	function parseCourseRangeDate(dateText, courseStart, notBefore = courseStart) {
		let year = notBefore.getFullYear();
		let date = new Date(`${dateText}, ${year}`);

		while (date < notBefore) {
			year++;
			date = new Date(`${dateText}, ${year}`);
		}

		return date;
	}

	function buildCustomDateRangeEvents(courseInfoMap) {
		const events = [];

		for (const [courseCode, courseData] of Object.entries(courseInfoMap)) {
			for (const meeting of courseData.courseDayTime) {
				if (!meeting.rangeDates || !meeting.component) continue;

				for (const range of meeting.rangeDates) {
					const rangeStart = parseCourseRangeDate(range.startDate, courseData.courseDuration.start);
					const rangeEnd = parseCourseRangeDate(range.endDate, courseData.courseDuration.start, rangeStart);

					events.push({
						courseName: courseData.courseName,
						courseCode,
						component: meeting.component,
						time: [meeting.startTime, meeting.endTime],
						days: meeting.days.join(', '),
						location: meeting.location,
						start: rangeStart,
						end: rangeEnd,
						occurrence: range.occurrence,
						isCustomDateRange: true
					});
				}
			}
		}

		return events;
	}

	const api = {
		associateMeetingsWithComponents,
		buildCustomDateRangeEvents,
		getComponentCode,
		parseCourseRangeDate
	};

	root.VisualScheduleParser = api;

	if (typeof module !== 'undefined' && module.exports) {
		module.exports = api;
	}
})(typeof globalThis !== 'undefined' ? globalThis : this);
