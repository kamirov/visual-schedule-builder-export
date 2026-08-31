(function exposeCalendarHelpers(root) {
	const CAMPUS_COLOR_IDS = Object.freeze({
		loyola: '3',
		sgw: '11'
	});

	function normalizeLocation(location) {
		return String(location || '')
			.normalize('NFKD')
			.replace(/[\u0300-\u036f]/g, '')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, ' ')
			.trim()
			.replace(/\s+/g, ' ');
	}

	function classifyCampus(location) {
		const normalizedLocation = normalizeLocation(location);
		if (!normalizedLocation) return null;

		const words = normalizedLocation.split(' ');
		const isLoyola = words.includes('loyola') || words.includes('loy');
		const hasSirGeorgeWilliamsName = words.some((word, index) => (
			word === 'sir' &&
			words[index + 1] === 'george' &&
			words[index + 2] === 'williams'
		));
		const isSgw = words.includes('sgw') || hasSirGeorgeWilliamsName;

		if (isLoyola === isSgw) return null;
		return isLoyola ? 'loyola' : 'sgw';
	}

	function getColorIdForLocation(location) {
		const campus = classifyCampus(location);
		return campus ? CAMPUS_COLOR_IDS[campus] : undefined;
	}

	const helpers = {
		CAMPUS_COLOR_IDS,
		normalizeLocation,
		classifyCampus,
		getColorIdForLocation
	};

	root.VisualScheduleExportHelpers = helpers;

	if (typeof module !== 'undefined' && module.exports) {
		module.exports = helpers;
	}
})(typeof globalThis !== 'undefined' ? globalThis : this);
