const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { fileDigest } = require('../../../tools/release-files.js')

function selectFiles(files, assets, originals) {
	const current = new Map(assets.map(asset => [asset.name, asset]))
	return files.filter(file => {
		const name = path.basename(file)
		const asset = current.get(name)
		// During recovery, even an incomplete asset or one without a digest
		// occupies its name. Only restore names present before this run.
		if (originals !== undefined) return Object.hasOwn(originals, name) && !asset
		return asset?.state !== 'uploaded' || asset.digest !== fileDigest(file)
	})
}

if (require.main === module) {
	const mode = process.argv[2]
	const { RELEASE_TAG: tag, RELEASE_FILES, GITHUB_REPOSITORY, RUNNER_TEMP, GITHUB_OUTPUT } = process.env
	if (!['latest', 'checksum'].includes(tag) || !['retry', 'missing', 'verify'].includes(mode)) {
		throw new Error('Unexpected release tag or comparison mode')
	}
	const files = RELEASE_FILES.split(/\r?\n/).filter(Boolean)
	const assets = JSON.parse(execFileSync('gh', [
		'api', 'repos/' + GITHUB_REPOSITORY + '/releases/tags/' + tag,
		'--jq', '.assets | map({name, state, digest})'
	], { encoding: 'utf8' }))
	// The workflow keeps its original digest snapshots until both uploads finish.
	const originals = mode === 'missing'
		? JSON.parse(fs.readFileSync(path.join(RUNNER_TEMP, tag + '.json'), 'utf8'))
		: undefined
	const pending = selectFiles(files, assets, originals)
	console.log(tag + ' ' + mode + ': ' + pending.length + ' of ' + files.length + ' files')
	if (pending.length) {
		if (mode === 'verify') {
			console.error('::error::Some requested assets are still missing or outdated on ' + tag)
			console.error(pending.join('\n'))
			process.exitCode = 1
		} else {
			fs.appendFileSync(GITHUB_OUTPUT, 'files<<EOF\n' + pending.join('\n') + '\nEOF\n')
		}
	}
}

module.exports = { selectFiles }
