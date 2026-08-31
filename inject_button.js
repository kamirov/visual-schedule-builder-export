// -----------------------------------------------------
// 1) SETUP CLICK OUTSIDE LOGIC
// -----------------------------------------------------
const EXPORT_LOG_PREFIX = '[VSB Export]';

function snapshotForLog(value) {
	return JSON.parse(JSON.stringify(value));
}

function logExportStage(stage, value) {
	console.info(`${EXPORT_LOG_PREFIX} ${stage}`, snapshotForLog(value));
}

function setupClickOutsideToClose(popupElement, buttonElement, onClose) {
	// Keep the handler reference so we can remove/re-add if desired
	const handleClickOutside = (event) => {
		const isOutside = !popupElement.contains(event.target) && event.target !== buttonElement;
		const isVisible = popupElement.style.display === 'block';
		if (isOutside && isVisible) {
			onClose();
		}
	};


	// Register once, don’t remove
	document.addEventListener('click', handleClickOutside);
}

// -----------------------------------------------------
// 2) HANDLE POPUP SHOW/HIDE
// -----------------------------------------------------
let isPopupOpen = false;
let preparedCalendarFile = null;
const popupWindow = document.createElement('div');
const exportBtn = document.createElement('button');
stylePopupElement(popupWindow); // helper to add your styles

async function togglePopup() {
	if (!isPopupOpen) {
		await showPopup();
	} else {
		hidePopup();
	}
}

async function getHolidaySchedules() {
	let holidaySchedules = {};
	try {
		const currentTermId = getCurrentTermId();
		//console.log('Debug: Current term ID -', currentTermId);
		if (!currentTermId) {
			throw new Error('No term ID found.');
		}
		const termBundleData = await fetchTermBundle(currentTermId);
		holidaySchedules = termBundleData.holidayschedules || {};
		logExportStage('Retrieved holiday schedules', {
			termId: currentTermId,
			holidaySchedules
		});
	} catch (error) {
		console.error('Error fetching term bundle:', error);
		return {};
	}
	return holidaySchedules;
}

async function showPopup() {
	isPopupOpen = true;
	let holidaySchedules = await getHolidaySchedules();
	//console.log('Debug: Holiday schedules -', holidaySchedules);
	positionPopupBelowButton(exportBtn, popupWindow); // Position popup relative to the button
	popupWindow.style.display = 'block';

	if (!preparedCalendarFile) {
		popupWindow.innerHTML = `
      <h3 style="text-align:center;border-bottom:2px solid #912338">Ready To Export!</h3>
      <br>
      <p>You can click on Go! to start the export</p>
    `;

		// Build up events from DOM
		let events = extractEventsFromSchedule();
		events = removeDuplicateEvents(events);

		// "Go" button
		const goBtn = document.createElement('button');
		goBtn.textContent = 'Go!';
		goBtn.className = 'big_button'
		goBtn.style.width = '100%';
		goBtn.addEventListener('click', (event) => {
			event.stopPropagation();
			popupWindow.innerHTML = `
                <div style="text-align: center;">
                    <p>Exporting...</p>
                    <div class="spinner"></div>
                </div>
            `;
			addSpinnerStyle();

			// Convert each schedule entry to a portable calendar event
			const calendarEvents = [];
			for (const e of events) {
				const gcEvent = createEvent(e, holidaySchedules);
				if (gcEvent) calendarEvents.push(gcEvent);
			}
			prepareIcalDownloads(calendarEvents);
		});

		popupWindow.appendChild(goBtn);
		document.body.appendChild(popupWindow);
	} else {
		renderIcalDownload(preparedCalendarFile);
	}
}

function hidePopup() {
	isPopupOpen = false;
	popupWindow.style.display = 'none';
}

// -----------------------------------------------------
// 3) CREATE & INSERT BUTTON
// -----------------------------------------------------
function createExportButton() {
	exportBtn.className = 'mdl-button mdl-button--raised mdl-button--accent';
	exportBtn.textContent = 'Export';
	exportBtn.addEventListener('click', togglePopup);

	// Insert before last child of parent
	const parent = document.getElementsByClassName('main_menu_button')[0].parentNode;
	parent.insertBefore(exportBtn, parent.lastElementChild);

	setupClickOutsideToClose(popupWindow, exportBtn, hidePopup);
}

createExportButton();

// -----------------------------------------------------
// 4) EXTRACT EVENTS & MATCH UP INFO
// -----------------------------------------------------
function extractEventsFromSchedule() {
	const events = [];

	// 1) Gather from .time_block
	const courseContainer = document.querySelector('.weekTimes');
	if (!courseContainer) return events;
	const timeBlocks = courseContainer.getElementsByClassName('time_block');

	for (const block of timeBlocks) {
		const nodeList = block.querySelector('.nonmobile')?.childNodes || [];
		if (nodeList.length >= 3) {
			events.push({
				courseName: '',
				courseCode: nodeList[0].textContent.trim(),
				component: nodeList[2].textContent.trim(),
				time: [],
				days: '',
				location: '',
				start: null,
				end: null,
			});
		}
	}
	logExportStage('Retrieved displayed schedule blocks', events);

	// 2) Build courseInfoMap
	const courseBoxes = document.getElementById('legend_box')?.getElementsByClassName('course_box') || [];
	const courseInfoMap = buildCourseInfoMap(courseBoxes);

	// 3) Match them
	matchEventsToCourseInfo(events, courseInfoMap);
	logExportStage('Matched schedule events', events);

	return events;
}

function buildCourseInfoMap(courseBoxes) {
	const map = {};
	for (const box of courseBoxes) {
		const base = box.querySelector('.legend_table .tr .td');
		if (!base) continue;

		// Grab the .course_header .header_cell childNodes
		const courseHeader = base.querySelector('.course_header .header_cell')?.childNodes;
		if (!courseHeader || courseHeader.length < 6) continue;

		const courseCode = courseHeader[0].textContent.trim();
		const courseDuration = parseDate(courseHeader[1].childNodes);
		const session = courseHeader[2].textContent.trim();
		const courseName = courseHeader[3].childNodes[1]?.textContent.trim() || '';
		const rawDayTimeSegments = getDayTimeSegments(courseHeader[5].childNodes);
		const dayTimeData = parseDayTime(courseHeader[5].childNodes);

		const vsbSelection = base.querySelector('.vsbselectionnew');
		const componentsPlusLocation = extractContent(vsbSelection);
		const meetings = VisualScheduleParser.associateMeetingsWithComponents(
			dayTimeData,
			componentsPlusLocation
		);

		if (meetings.length !== componentsPlusLocation.length) {
			console.warn(`${EXPORT_LOG_PREFIX} Component/meeting count mismatch`, {
				courseCode,
				componentCount: componentsPlusLocation.length,
				meetingCount: meetings.length
			});
		}

		map[courseCode] = {
			courseName,
			session,
			courseDuration,
			courseDayTime: meetings,
			componentsPlusLocation
		};

		logExportStage('Retrieved course information', {
			courseCode,
			courseName,
			session,
			courseDuration,
			rawDayTimeSegments,
			componentsPlusLocation,
			parsedMeetings: meetings
		});
	}
	return map;
}

function matchEventsToCourseInfo(events, courseInfoMap) {
	for (const event of events) {
		const courseData = courseInfoMap[event.courseCode];
		if (!courseData) {
			console.warn(`${EXPORT_LOG_PREFIX} No course information found`, event);
			continue;
		}

		const matchingMeeting = courseData.courseDayTime.find(meeting => (
			meeting.component === event.component && !meeting.rangeDates
		));

		if (!matchingMeeting) {
			console.warn(`${EXPORT_LOG_PREFIX} No regular meeting matched`, {
				courseCode: event.courseCode,
				component: event.component
			});
			continue;
		}

		event.courseName = courseData.courseName;
		event.location = matchingMeeting.location;
		event.time = [matchingMeeting.startTime, matchingMeeting.endTime];
		event.days = matchingMeeting.days.join(', ');
		event.start = courseData.courseDuration.start;
		event.end = courseData.courseDuration.end;
	}

	events.push(...VisualScheduleParser.buildCustomDateRangeEvents(courseInfoMap));
}

function removeDuplicateEvents(events) {
	const uniqueEvents = events.filter((event, index, allEvents) => {
		const key = getEventIdentity(event);
		return index === allEvents.findIndex(candidate => getEventIdentity(candidate) === key);
	});
	logExportStage('Deduplicated schedule events', uniqueEvents);
	return uniqueEvents;
}

function getEventIdentity(event) {
	return [
		event.courseCode,
		event.component,
		event.start?.getTime(),
		event.end?.getTime(),
		event.time?.join('-'),
		event.days
	].join('|');
}

// -----------------------------------------------------
// 5) CREATE CALENDAR EVENT & EXPORT
// -----------------------------------------------------
function createEvent(event, holidaySchedules) {
	// Validate event.start
	if (!(event.start instanceof Date) || isNaN(event.start)) {
		console.warn('Invalid or missing event start date:', event);
		return null;
	}
	if (!(event.end instanceof Date) || isNaN(event.end)) {
		console.warn('Invalid or missing event end date:', event.end);
		return null;
	}

	// Convert times to 24-hour
	const start24 = convertTo24Hour(event.time[0]);
	const end24   = convertTo24Hour(event.time[1]);

	// Create new dates for the actual start/end times
	const startDateTime = new Date(
		event.start.getFullYear(),
		event.start.getMonth(),
		event.start.getDate(),
		start24.hours,
		start24.minutes
	);

	const endDateTime = new Date(
		event.start.getFullYear(),
		event.start.getMonth(),
		event.start.getDate(),
		end24.hours,
		end24.minutes
	);

	const untilDateTime = new Date(
		event.end.getFullYear(),
		event.end.getMonth(),
		event.end.getDate(),
		end24.hours,
		end24.minutes
	);

	// Adjust date offsets if needed (Mon/Tue/Wed, etc.)
	const daysArray = event.days.split(',').map(d => d.trim());
	shiftDatesByWeekday(startDateTime, endDateTime, daysArray[0]);

	// Generate an exclusion list for holidays
	const exclusions = generateHolidayExclusions(holidaySchedules, startDateTime, untilDateTime);

	// Calculate the last day (UNTIL in RRULE)
	const untilStr   = formatUntilDate(untilDateTime);

	// Handle recurrence frequency (weekly, biweekly, etc.)
	const interval = typeof event.occurrence === 'number' ? event.occurrence : 1;
	const byDayStr = toByDay(daysArray);
	const recurrenceRule = `RRULE:FREQ=WEEKLY;INTERVAL=${interval};UNTIL=${untilStr};BYDAY=${byDayStr}`;

	const calendarEvent = {
		kind: 'calendar#event',
		summary: `${event.courseCode} ${event.component}`,
		location: event.location,
		start: {
			dateTime: formatLocalDateTime(startDateTime),
			timeZone: 'America/Toronto',
		},
		end: {
			dateTime: formatLocalDateTime(endDateTime),
			timeZone: 'America/Toronto',
		},
		recurrence: [
			recurrenceRule,
			...exclusions
		]
	};

	return calendarEvent;
}

function prepareIcalDownloads(eventArray) {
	if (!eventArray || !Array.isArray(eventArray) || eventArray.length === 0) {
		popupWindow.innerHTML = 'No schedule to export.';
		return;
	}

	logExportStage('Final calendar events used for export', eventArray);
	preparedCalendarFile = VisualScheduleIcalExport.buildCalendarExport(eventArray);
	console.info(`${EXPORT_LOG_PREFIX} Generated iCalendar file`, {
		filename: preparedCalendarFile.filename,
		eventCount: preparedCalendarFile.eventCount,
		content: preparedCalendarFile.content
	});
	renderIcalDownload(preparedCalendarFile);
}

function renderIcalDownload(calendarFile) {
	popupWindow.replaceChildren();

	const heading = document.createElement('h3');
	heading.textContent = 'Calendar file ready';
	heading.style.textAlign = 'center';
	heading.style.borderBottom = '2px solid #912338';
	popupWindow.appendChild(heading);

	const instructions = document.createElement('p');
	instructions.textContent = 'Download the file and import it into Google Calendar. You can adjust event colors after importing.';
	instructions.style.margin = '12px 0';
	popupWindow.appendChild(instructions);

	const downloadButton = document.createElement('button');
	downloadButton.className = 'big_button';
	downloadButton.style.width = '100%';
	downloadButton.style.marginTop = '8px';
	downloadButton.textContent = `Download Concordia calendar (${calendarFile.eventCount})`;
	downloadButton.addEventListener('click', (event) => {
		event.stopPropagation();
		downloadIcalFile(calendarFile);
		downloadButton.textContent = `Downloaded Concordia calendar (${calendarFile.eventCount})`;
	});
	popupWindow.appendChild(downloadButton);
}

function downloadIcalFile(calendarFile) {
	const blob = new Blob([calendarFile.content], { type: 'text/calendar;charset=utf-8' });
	const objectUrl = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = objectUrl;
	link.download = calendarFile.filename;
	document.body.appendChild(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

}

// -----------------------------------------------------
// 6) HELPER FUNCTIONS
// -----------------------------------------------------
function parseDate(rawDates) {
	if (!rawDates || rawDates.length < 2) {
		return { start: null, end: null };
	}
	const yearMatch       = rawDates[0].textContent.match(/\b\d{4}\b/);
	const dateRangeMatch  = rawDates[1].textContent.match(/(\w{3} \d{1,2}) - (\w{3} \d{1,2})/);
	if (!yearMatch || !dateRangeMatch) {
		return { start: null, end: null };
	}

	const startYear = parseInt(yearMatch[0], 10);
	const startDateText = dateRangeMatch[1];
	const endDateText = dateRangeMatch[2];

	let startDate = new Date(`${startDateText}, ${startYear}`);

	// Infer the year for the end date
	let endDateYear = startYear;
	const startMonth = startDate.getMonth();
	const endDate = new Date(`${endDateText}, ${startYear}`);
	const endMonth = endDate.getMonth();

	// Edge case for Fall/Winter term
	if (endMonth < startMonth) {
		endDateYear = startYear + 1;
	}

	const finalEndDate = new Date(`${endDateText}, ${endDateYear}`);

	return { start: startDate, end: finalEndDate };
}

function getDayTimeSegments(dayTimeNodes) {
	return Array.from(dayTimeNodes)
		.filter(node => node.nodeType === Node.TEXT_NODE && node.nodeValue.trim())
		.map(textNode => textNode.nodeValue.trim());
}

function parseDayTime(dayTimeNodes) {
	return getDayTimeSegments(dayTimeNodes)
		.map(segment => {
			// Match for regular day and time format
			const dayTimeMatch = segment.match(/^([\w,\s]+)\s*:\s*([\d:APM\s]+)\s+to\s+([\d:APM\s]+)$/);

			if (dayTimeMatch) {
				const [, dayStr, startTime, endTime] = dayTimeMatch;
				const days = dayStr.split(',').map(d => d.trim());
				return { days, startTime, endTime, raw: segment, occurrence: 1 };
			}

			// Match for date range and time
			const dateRangeMatch = segment.match(/^([\w]+)\s+([\w]+\s+\d+)\s+-\s+([\w]+\s+\d+):\s*([\d:APM\s]+)\s+to\s+([\d:APM\s]+)$/);

			if (dateRangeMatch) {
				const [, dayStr, startDateStr, endDateStr, startTime, endTime] = dateRangeMatch;
				const days = dayStr.split(',').map(d => d.trim());
				const startDate = new Date(`${startDateStr} 2023`);
				const endDate = new Date(`${endDateStr} 2023`);
				return {
					days,
					startTime,
					endTime,
					raw: segment,
					rangeDates: [{
						startDate,
						endDate,
						occurrence: 'custom'
					}]
				};
			}

			return null;
		})
		.filter(Boolean)
		.reduce((acc, entry) => {
			if (entry.rangeDates) {
				// Check for an existing entry to potentially merge
				const existingEntry = acc.find(e =>
					e.rangeDates &&
					e.days.join(',') === entry.days.join(',') &&
					e.startTime === entry.startTime &&
					e.endTime === entry.endTime
				);

				if (existingEntry) {
					// Check for gaps between date ranges
					const lastRange = existingEntry.rangeDates[existingEntry.rangeDates.length - 1];
					const newRange = entry.rangeDates[0];
					const daysBetween = (newRange.startDate - lastRange.endDate) / (1000 * 60 * 60 * 24);

					if (daysBetween <= 1) {
						// Merge the ranges if there's no significant gap
						lastRange.endDate = newRange.endDate;
					} else {
						// Add as a new range if there's a gap
						existingEntry.rangeDates.push({
							startDate: newRange.startDate,
							endDate: newRange.endDate,
							occurrence: calculateOccurrence(entry.raw)
						});
					}
					existingEntry.raw += `; ${entry.raw}`;
				} else {
					// Add new entry with calculated occurrence
					entry.rangeDates[0].occurrence = calculateOccurrence(entry.raw);
					acc.push(entry);
				}
			} else {
				acc.push(entry);
			}

			return acc;
		}, [])
		.map(entry => {
			if (entry.rangeDates) {
				const options = { month: 'short', day: 'numeric' };
				return {
					days: entry.days,
					rangeDates: entry.rangeDates.map(range => ({
						startDate: range.startDate.toLocaleDateString('en-US', options),
						endDate: range.endDate.toLocaleDateString('en-US', options),
						occurrence: range.occurrence
					})),
					startTime: entry.startTime,
					endTime: entry.endTime,
					raw: entry.raw
				};
			}
			return entry;
		});
}

function calculateOccurrence(raw) {
	// Split the raw string into individual date range segments
	const segments = raw.split(';').map(s => s.trim());

	// Extract dates from each segment
	const dateRanges = segments.map(segment => {
		const match = segment.match(/(\w+)\s+(\w+\s+\d+)\s+-\s+(\w+\s+\d+):/);
		if (!match) return null;

		const [, dayOfWeek, startDateStr, endDateStr] = match;
		return new Date(`${startDateStr} 2023`);
	}).filter(Boolean);

	if (dateRanges.length < 2) {
		return 1; // Default to weekly if we can't determine pattern
	}

	// Calculate intervals between consecutive start dates
	const intervals = [];
	for (let i = 1; i < dateRanges.length; i++) {
		const diffInDays = (dateRanges[i] - dateRanges[i-1]) / (1000 * 60 * 60 * 24);
		intervals.push(diffInDays);
	}

	// Calculate the average interval
	const averageInterval = intervals.reduce((sum, interval) => sum + interval, 0) / intervals.length;

	// Convert days to weeks (rounding to nearest whole number)
	return Math.round(averageInterval / 7);
}

function extractContent(component) {
	if (!component) return [];

	const detailsTable = component.querySelector('.selection_row .selection_table .inner_legend_table');
	if (!detailsTable || !detailsTable.childNodes[0]) return [];

	const detailsRows = detailsTable.childNodes[0].childNodes;
	if (!detailsRows) return [];

	const filteredRows = Array.from(detailsRows).filter(row => {
		return row.tagName === 'TR' && row.querySelector('td[align="right"]');
	});

	return filteredRows.map(row => {
		const typeBlock = row.querySelector('.type_block')?.textContent.trim() || '';
		const method    = row.querySelector('.instructional_method_block')?.textContent.trim() || '';
		const location  = row.querySelector('.location_block')?.textContent.trim() || '';
		return { type: typeBlock, instructionalMethod: method, location };
	});
}

function formatLocalDateTime(date) {
	// e.g. returns "2025-01-14T17:45:00"
	const yyyy = date.getFullYear();
	const mm   = String(date.getMonth() + 1).padStart(2, '0');
	const dd   = String(date.getDate()).padStart(2, '0');
	const hh   = String(date.getHours()).padStart(2, '0');
	const min  = String(date.getMinutes()).padStart(2, '0');
	return `${yyyy}-${mm}-${dd}T${hh}:${min}:00`;
}

function convertTo24Hour(timeStr) {
	if (!timeStr) return { hours: 0, minutes: 0 };

	const [rawTime, ampm] = timeStr.split(/\s+/);
	const [rawHours, rawMinutes] = rawTime.split(':');

	let hours = parseInt(rawHours, 10);
	const minutes = parseInt(rawMinutes, 10);

	if (ampm?.toUpperCase() === 'PM' && hours < 12) hours += 12;
	if (ampm?.toUpperCase() === 'AM' && hours === 12) hours = 0;

	return { hours, minutes };
}

function shiftDatesByWeekday(start, end, firstDay) {
	const startDay = start.getDay();

	const dayToOffset = {
		Mon: 1 - startDay,
		Tue: 2 - startDay,
		Wed: 3 - startDay,
		Thu: 4 - startDay,
		Fri: 5 - startDay
	}

	const offset = dayToOffset[firstDay] || 0;
	start.setDate(start.getDate() + offset);
	end.setDate(end.getDate() + offset);
}

function formatUntilDate(date) {
	return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function formatExdate(date) {
	const yyyy = date.getFullYear();
	const mm = String(date.getMonth() + 1).padStart(2, '0');
	const dd = String(date.getDate()).padStart(2, '0');
	const hh = String(date.getHours()).padStart(2, '0');
	const min = String(date.getMinutes()).padStart(2, '0');
	const ss = String(date.getSeconds()).padStart(2, '0');
	return `${yyyy}${mm}${dd}T${hh}${min}${ss}`;
}


function toByDay(dayArr) {
	const dayMap = { Mon: 'MO', Tue: 'TU', Wed: 'WE', Thu: 'TH', Fri: 'FR' };
	return dayArr.map(d => dayMap[d] || '').filter(Boolean).join(',');
}

// Just a style helper
function stylePopupElement(elem) {
	elem.style.display = 'none';
	elem.style.position = 'absolute';
	elem.style.top = '45px';
	elem.style.right = '0px';
	elem.style.zIndex = '9999';
	elem.style.minWidth = '200px';
	elem.style.padding = '16px';
	elem.style.background = '#fff';
	elem.style.border = '1px solid #ddd';
	elem.style.borderRadius = '2px';
	elem.style.boxShadow =
		'0 2px 2px 0 rgba(0, 0, 0, .14), ' +
		'0 3px 1px -2px rgba(0, 0, 0, .2), ' +
		'0 1px 5px 0 rgba(0, 0, 0, .12)';
}

function positionPopupBelowButton(buttonElement, popupElement) {
	const buttonRect = buttonElement.getBoundingClientRect();
	popupElement.style.top = `${window.scrollY + buttonRect.bottom + 5}px`; // Below the button
}

function addSpinnerStyle() {
	const style = document.createElement('style');
	style.textContent = `
        .spinner {
            width: 30px;
            height: 30px;
            margin: 10px auto;
            border: 4px solid #f3f3f3;
            border-radius: 50%;
            border-top: 4px solid #912338;
            animation: spin 1s linear infinite;
        }

        @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
        }
    `;
	document.head.appendChild(style);
}

function getCurrentTermId() {
	// First, extract the term text from the header label
	const headerTermLabel = document.querySelector('.autho_text.header_invader_text_top.active-term-label');
	if (!headerTermLabel) return null;

	const termText = headerTermLabel.textContent.trim();

	// Find the matching menu item in the main menu
	const menuItems = document.querySelectorAll('.main_menu .menu_item.select_term');

	for (const menuItem of menuItems) {
		// Check if the menu item text matches the header term label
		if (menuItem.textContent.trim() === termText) {
			// Extract the term ID from the onclick attribute
			const onclickAttr = menuItem.getAttribute('onclick');
			const termIdMatch = onclickAttr.match(/UU\.caseChangeTermIfOkay\((\d+)\)/);

			return termIdMatch ? termIdMatch[1] : null;
		}
	}

	return null;
}

function generateHolidayExclusions(holidaySchedules, startDate, endDate, timeZone = 'America/Toronto') {
	const exclusions = [];
	const scheduleKeys = Object.keys(holidaySchedules);

	// Loop through all the days between startDate and endDate
	const currentDate = new Date(startDate);
	while (currentDate <= endDate) {
		const dayCode = getDayCode(currentDate, timeZone);

		for (const scheduleKey of scheduleKeys) {
			if (isHoliday(scheduleKey, dayCode, holidaySchedules)) {
				exclusions.push(formatExdate(currentDate));
				break;
			}
		}

		// Move to the next day
		currentDate.setDate(currentDate.getDate() + 1);
	}

	// Return exclusions formatted for RRULE
	return exclusions.map(date => `EXDATE;TZID=${timeZone}:${date}`);
}

function isHoliday(scheduleKey, dayCode, holidaySchedules) {
	const sched = holidaySchedules[scheduleKey];
	return sched && sched.holidays && sched.holidays[dayCode] ? true : false;
}

async function fetchTermBundle(termId) {
	const response = await fetch(`https://vsb.concordia.ca/api/v2/classextras/termbundle?term=${termId}`);
	if (!response.ok) {
		throw new Error('Network response was not ok');
	}
	return response.json();
}

function getDayCode(date, timeZone) {
	if (!(date instanceof Date)) {
		throw new Error("Input must be a Date object.");
	}

	// Calculate the number of milliseconds since December 31, 2007
	const referenceDate = new Date(2007, 11, 31);
	const timeDifference = normalizeToTimeZone(date, timeZone).getTime() - normalizeToTimeZone(referenceDate, timeZone).getTime();

	return Math.ceil(timeDifference / (1000 * 60 * 60 * 24));
}

function normalizeToTimeZone(d, tz) {
	const options = { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric' };
	// Format the date into its parts for the specified time zone
	const formatter = new Intl.DateTimeFormat('en-US', options);
	const parts = formatter.formatToParts(d);
	let year, month, day;
	for (const part of parts) {
		if (part.type === 'year') {
			year = part.value;
		} else if (part.type === 'month') {
			month = part.value;
		} else if (part.type === 'day') {
			day = part.value;
		}
	}
	// Create a new Date at local midnight corresponding to the date in that time zone.
	// Note: This new Date is constructed in local time but its components match the target time zone.
	return new Date(year, month - 1, day);
}
