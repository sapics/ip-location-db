const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { selectFiles } = require('./check')
const { fileDigest } = require('../../../tools/release-files.js')

const uploaded = { name: path.basename(__filename), state: 'uploaded', digest: fileDigest(__filename) }

test('retry and verification compare SHA-256 and require a completed upload', () => {
	assert.deepEqual(selectFiles([__filename], [uploaded]), [])
	for (const change of [{ digest: 'outdated' }, { digest: null }, { state: 'starter' }]) {
		assert.deepEqual(selectFiles([__filename], [{ ...uploaded, ...change }]), [__filename])
	}
	assert.deepEqual(selectFiles([__filename], []), [__filename])
})

test('recovery only selects previously published files that have disappeared', () => {
	for (const suffix of ['', '.sha256']) {
		const paths = ['gone', 'old', 'partial', 'unknown', 'new'].map(name => 'output/' + name + '.csv' + suffix)
		const [gone, old, partial, unknown] = paths.map(file => path.basename(file))
		const originals = { [gone]: 'old', [old]: 'old', [partial]: 'old', [unknown]: 'old' }
		const current = [
			{ name: old, state: 'uploaded', digest: 'old' },
			{ name: partial, state: 'starter' },
			{ name: unknown, state: 'uploaded', digest: null }
		]
		assert.deepEqual(selectFiles(paths, current, originals), [paths[0]])
		current.push({ name: gone, state: 'uploaded', digest: 'reappeared' })
		assert.deepEqual(selectFiles(paths, current, originals), [])
	}
})
