const fs = require('fs')
const path = require('path')
const execSync = require('child_process').execSync
const { fileDigest } = require('./release-files')
const published = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) : {}
const isWin = process.platform === 'win32'
const topDir = path.resolve(__dirname, '..')
const mmdbCmd = path.join(topDir, 'ip-location-to-mmdb-' + (isWin ? 'windows-x64.exe' : 'linux-x64.bin'))

var run = function(){
	var dirs = fs.readdirSync(topDir).filter(v => v.endsWith('-city') || v.endsWith('-country') || v.endsWith('-asn')).filter(v => fs.statSync(path.join(topDir, v)).isDirectory())
	for(var dir of dirs){
		var inputV4 = path.join(topDir, dir, dir + '-ipv4.csv')
		var inputV6 = path.join(topDir, dir, dir + '-ipv6.csv')
		var outputV4 = path.join(topDir, dir, dir + '-ipv4.mmdb')
		var outputV6 = path.join(topDir, dir, dir + '-ipv6.mmdb')
		var outputV46 = path.join(topDir, dir, dir + '.mmdb')
		const city = dir.endsWith('-city')
		const source4 = city ? inputV4 + '.gz' : inputV4
		const source6 = city ? inputV6 + '.gz' : inputV6
		if(!fs.existsSync(source4) || !fs.existsSync(source6)) continue

		const changed4 = published[path.basename(source4)] !== fileDigest(source4)
		const changed6 = published[path.basename(source6)] !== fileDigest(source6)
		const build4 = changed4 || !published[path.basename(outputV4)]
		const build6 = changed6 || !published[path.basename(outputV6)]
		const buildBoth = !city && (changed4 || changed6 || !published[path.basename(outputV46)])
		if(city){
			// commit.sh also needs the extracted CSV to create a missing .7z archive.
			for(const [input, build] of [[inputV4, build4], [inputV6, build6]]){
				if(build || !published[path.basename(input) + '.7z']){
					execSync('7z e -aoa -bd -bso0 -bsp0 -o' + path.join(topDir, dir) + ' ' + input + '.gz')
				}
			}
		}
		if(!build4 && !build6 && !buildBoth) continue
		console.log(dir)
		var geoip2 = city ? '' : ' -geoip2 -description "ip-location-db - ' + dir + '"'
		for(var recordSize of [24, 28]){
			if(recordSize === 24 && dir.includes('dbip-city')) continue;
			try{
				if(buildBoth){
					execSync(mmdbCmd + geoip2 + ' -i ' + inputV4 + ' -i ' + inputV6 + ' -o ' + outputV46 + ' -r ' + recordSize)
				}
				if(build4) execSync(mmdbCmd + geoip2 + ' -i ' + inputV4 + ' -o ' + outputV4 + ' -r ' + recordSize)
				if(build6) execSync(mmdbCmd + geoip2 + ' -i ' + inputV6 + ' -o ' + outputV6 + ' -r ' + recordSize)
				break
			}catch(e){
				if(recordSize === 28) throw e
				console.warn(e)
			}
		}
	}
}

run()
