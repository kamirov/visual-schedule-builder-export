const CALENDAR_API_ROOT = 'https://www.googleapis.com/calendar/v3';
const DEFAULT_CALENDAR_NAME = 'Concordia';
const CALENDAR_TIME_ZONE = 'America/Toronto';
const LOG_PREFIX = '[VSB Export]';

function isOAuthClientConfigured(clientId) {
	return (
		typeof clientId === 'string' &&
		clientId.trim().endsWith('.apps.googleusercontent.com')
	);
}

async function readErrorBody(response) {
	try {
		return await response.text();
	} catch (_error) {
		return '';
	}
}

async function createCalendar(token, calendarName, fetchImpl = fetch) {
	console.info(`${LOG_PREFIX} Creating secondary calendar`, {
		calendarName,
		timeZone: CALENDAR_TIME_ZONE
	});
	const response = await fetchImpl(`${CALENDAR_API_ROOT}/calendars`, {
		method: 'POST',
		headers: {
			'Authorization': `Bearer ${token}`,
			'Content-Type': 'application/json'
		},
		body: JSON.stringify({
			summary: calendarName,
			timeZone: CALENDAR_TIME_ZONE
		})
	});

	if (!response.ok) {
		const errorBody = await readErrorBody(response);
		console.error(`${LOG_PREFIX} Calendar creation request failed`, {
			status: response.status,
			errorBody
		});
		throw new Error(`Google Calendar returned ${response.status}${errorBody ? `: ${errorBody}` : ''}`);
	}

	const calendar = await response.json();
	if (!calendar.id) {
		console.error(`${LOG_PREFIX} Calendar creation response did not include an ID`);
		throw new Error('Google Calendar did not return a calendar ID');
	}

	console.info(`${LOG_PREFIX} Secondary calendar created`);
	return calendar;
}

async function exportEventsToNewCalendar(token, events, calendarName, fetchImpl = fetch) {
	const calendar = await createCalendar(token, calendarName, fetchImpl);
	const eventUrl = `${CALENDAR_API_ROOT}/calendars/${encodeURIComponent(calendar.id)}/events`;
	let successfulRequests = 0;

	for (let i = 0; i < events.length; i++) {
		try {
			const response = await fetchImpl(eventUrl, {
				method: 'POST',
				headers: {
					'Authorization': `Bearer ${token}`,
					'Content-Type': 'application/json'
				},
				body: JSON.stringify(events[i])
			});

			if (!response.ok) {
				const errorBody = await readErrorBody(response);
				console.error(`${LOG_PREFIX} Event creation request failed`, {
					eventIndex: i,
					status: response.status,
					errorBody
				});
				throw new Error(`Google Calendar returned ${response.status}${errorBody ? `: ${errorBody}` : ''}`);
			}

			await response.json();
			console.info(`${LOG_PREFIX} Event created`, { eventIndex: i });
			successfulRequests++;
		} catch (error) {
			console.error(`${LOG_PREFIX} Failed to create event`, {
				eventIndex: i,
				message: error.message
			});
		}
	}

	console.info(`${LOG_PREFIX} Export finished`, {
		created: successfulRequests,
		total: events.length
	});
	return {
		calendarId: calendar.id,
		created: successfulRequests,
		total: events.length
	};
}

function registerMessageListener() {
	chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
		if (
			!request ||
			request.type !== 'EXPORT_TO_GOOGLE_CALENDAR' ||
			!Array.isArray(request.events)
		) {
			console.error('Invalid request format');
			sendResponse({
				success: false,
				error: 'Invalid request format'
			});
			return true;
		}

		const events = request.events;
		const calendarName = typeof request.calendarName === 'string' && request.calendarName.trim()
			? request.calendarName.trim()
			: DEFAULT_CALENDAR_NAME;
		const oauthClientId = chrome.runtime.getManifest().oauth2?.client_id;

		console.info(`${LOG_PREFIX} Export requested`, {
			calendarName,
			eventCount: events.length
		});

		if (!isOAuthClientConfigured(oauthClientId)) {
			const error = 'OAuth is not configured. Replace oauth2.client_id in manifest.json with a Google OAuth client ID for this Chrome extension.';
			console.error(`${LOG_PREFIX} ${error}`);
			sendResponse({
				success: false,
				stage: 'configuration',
				error,
				created: 0,
				total: events.length
			});
			return true;
		}

		console.info(`${LOG_PREFIX} Requesting Google authorization`);
		chrome.identity.getAuthToken({ interactive: true }, async (token) => {
			if (chrome.runtime.lastError) {
				console.error(`${LOG_PREFIX} Google authorization failed`, {
					message: chrome.runtime.lastError.message
				});
				sendResponse({
					success: false,
					stage: 'authentication',
					error: `Authentication error: ${chrome.runtime.lastError.message}`
				});
				return;
			}

			if (!token) {
				console.error(`${LOG_PREFIX} Google authorization returned no token`);
				sendResponse({
					success: false,
					stage: 'authentication',
					error: 'No authentication token received'
				});
				return;
			}

			try {
				console.info(`${LOG_PREFIX} Google authorization succeeded`);
				const result = await exportEventsToNewCalendar(token, events, calendarName);
				sendResponse({
					success: result.created > 0,
					calendarId: result.calendarId,
					created: result.created,
					total: result.total
				});

				if (result.created > 0) {
					chrome.tabs.create({ url: 'https://calendar.google.com' });
				}
			} catch (error) {
				console.error(`${LOG_PREFIX} Failed to create calendar`, {
					message: error.message
				});
				sendResponse({
					success: false,
					stage: 'calendar',
					error: error.message,
					created: 0,
					total: events.length
				});
			}
		});

		return true;
	});
}

if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
	registerMessageListener();
}

if (typeof module !== 'undefined' && module.exports) {
	module.exports = {
		CALENDAR_API_ROOT,
		DEFAULT_CALENDAR_NAME,
		CALENDAR_TIME_ZONE,
		createCalendar,
		exportEventsToNewCalendar,
		isOAuthClientConfigured
	};
}
