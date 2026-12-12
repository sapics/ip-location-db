const fs = require('node:fs')
const path = require('node:path')
const { hash } = require('node:crypto')

const digest = data => 'sha256:' + hash('sha256', data)
const fileDigest = file => digest(fs.readFileSync(file))
module.exports = { fileDigest }

if (require.main === module) {
	const latest = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
	const checksum = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'))
	const files = []
	const checksums = []

	// Publish derived files before their inputs so a failed upload can be retried.
	for (const ext of ['mmdb', 'csv.7z', 'csv.gz', 'csv']) {
		for (const file of fs.globSync('*-{asn,country,city}/*.' + ext)) {
			const name = path.basename(file)
			const sha = fileDigest(file)
			if (latest[name] !== sha) files.push(file)
			latest[name] = sha
		}
	}

	// Also repair stale checksums for published files not generated on this run.
	for (const [name, sha] of Object.entries(latest)) {
		if (!/^[\w-]+\.(csv(\.gz|\.7z)?|mmdb)$/.test(name) || !/^sha256:[a-f0-9]{64}$/.test(sha)) continue
		const text = sha.slice(7) + '  ' + name + '\n'
		if (checksum[name + '.sha256'] === digest(text)) continue
		fs.mkdirSync('checksums', { recursive: true })
		const file = 'checksums/' + name + '.sha256'
		fs.writeFileSync(file, text)
		checksums.push(file)
	}

	for (const [key, list] of Object.entries({ files, checksums })) {
		console.log(key + ': ' + list.length + ' to upload')
		if (list.length) fs.appendFileSync(process.env.GITHUB_OUTPUT, key + '<<EOF\n' + list.join('\n') + '\nEOF\n')
	}
}
