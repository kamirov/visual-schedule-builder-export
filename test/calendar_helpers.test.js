const test = require('node:test');
const assert = require('node:assert/strict');

const {
	classifyCampus,
	getColorIdForLocation
} = require('../calendar_helpers.js');

test('recognizes Loyola names and standalone acronym variants', () => {
	for (const location of [
		'Loyola',
		'LOYOLA CAMPUS',
		'Loyola Campus - CC 308',
		'LOY / SP-110'
	]) {
		assert.equal(classifyCampus(location), 'loyola', location);
		assert.equal(getColorIdForLocation(location), '3', location);
	}
});

test('recognizes Sir George Williams names and standalone acronym variants', () => {
	for (const location of [
		'Sir George Williams',
		'SIR GEORGE WILLIAMS CAMPUS',
		'Sir George Williams Campus - Hall Building',
		'SGW, H-820'
	]) {
		assert.equal(classifyCampus(location), 'sgw', location);
		assert.equal(getColorIdForLocation(location), '11', location);
	}
});

test('does not treat substrings as campus aliases', () => {
	for (const location of ['Loyalty Building', 'SGWest Room', 'FLOYD-101', 'Sir George Williamson Building']) {
		assert.equal(classifyCampus(location), null, location);
		assert.equal(getColorIdForLocation(location), undefined, location);
	}
});

test('leaves missing, online, unknown, and ambiguous locations uncolored', () => {
	for (const location of ['', null, 'Online', 'TBD', 'LOY / SGW']) {
		assert.equal(classifyCampus(location), null, String(location));
		assert.equal(getColorIdForLocation(location), undefined, String(location));
	}
});
