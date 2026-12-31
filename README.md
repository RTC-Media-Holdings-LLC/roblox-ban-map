<div align="center">
	<picture>
		<source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
		<img src="assets/logo-light.svg" alt="RTC" width="168">
	</picture>
	<h1>Roblox Ban Map</h1>
	<p>A list of countries and US states where Roblox is blocked, restricted, under investigation or in court, with sources.</p>
	<a href="https://robloxrtc.com">robloxrtc.com</a>
</div>

<br>

![World map of the countries and US states on the list, coloured by status](assets/map.svg)

## Current status

<!-- now -->
Last checked on December 31, 2026.

<table>
<tr><th align="left">Status</th><th align="left">Places</th></tr>
<tr>
<td nowrap><img src="assets/blocked.svg" width="16" alt="">&nbsp;&nbsp;<b>Blocked</b> (8)</td>
<td><a href="data/countries/CN.json">China</a>, <a href="data/countries/EG.json">Egypt</a>, <a href="data/countries/IQ.json">Iraq</a>, <a href="data/countries/KP.json">North&nbsp;Korea</a>, <a href="data/countries/OM.json">Oman</a>, <a href="data/countries/PS.json">Palestine</a>, <a href="data/countries/QA.json">Qatar</a>, <a href="data/countries/TR.json">Turkey</a></td>
</tr>
<tr>
<td nowrap><img src="assets/sued.svg" width="16" alt="">&nbsp;&nbsp;<b>Suing Roblox</b> (12)</td>
<td><a href="data/countries/US.json">United&nbsp;States</a>, <a href="data/states/US-AR.json">Arkansas</a>, <a href="data/states/US-FL.json">Florida</a>, <a href="data/states/US-IN.json">Indiana</a>, <a href="data/states/US-KY.json">Kentucky</a>, <a href="data/states/US-LA.json">Louisiana</a>, <a href="data/states/US-NE.json">Nebraska</a>, <a href="data/states/US-NH.json">New&nbsp;Hampshire</a>, <a href="data/states/US-OK.json">Oklahoma</a>, <a href="data/states/US-PA.json">Pennsylvania</a>, <a href="data/states/US-TN.json">Tennessee</a>, <a href="data/states/US-UT.json">Utah</a></td>
</tr>
<tr>
<td nowrap><img src="assets/limited.svg" width="16" alt="">&nbsp;&nbsp;<b>Restricted</b> (13)</td>
<td><a href="data/countries/DZ.json">Algeria</a>, <a href="data/countries/BH.json">Bahrain</a>, <a href="data/countries/BR.json">Brazil</a>, <a href="data/countries/ID.json">Indonesia</a>, <a href="data/countries/JO.json">Jordan</a>, <a href="data/countries/KW.json">Kuwait</a>, <a href="data/countries/LB.json">Lebanon</a>, <a href="data/countries/RU.json">Russia</a>, <a href="data/countries/SA.json">Saudi&nbsp;Arabia</a>, <a href="data/countries/SY.json">Syria</a>, <a href="data/countries/AE.json">United&nbsp;Arab&nbsp;Emirates</a>, <a href="data/countries/VN.json">Vietnam</a>, <a href="data/countries/YE.json">Yemen</a></td>
</tr>
<tr>
<td nowrap><img src="assets/settled.svg" width="16" alt="">&nbsp;&nbsp;<b>Settled or lifted</b> (10)</td>
<td><a href="data/countries/AU.json">Australia</a>, <a href="data/states/US-AL.json">Alabama</a>, <a href="data/states/US-IA.json">Iowa</a>, <a href="data/states/US-KS.json">Kansas</a>, <a href="data/states/US-MS.json">Mississippi</a>, <a href="data/states/US-MT.json">Montana</a>, <a href="data/states/US-NV.json">Nevada</a>, <a href="data/states/US-SD.json">South&nbsp;Dakota</a>, <a href="data/states/US-TX.json">Texas</a>, <a href="data/states/US-WV.json">West&nbsp;Virginia</a></td>
</tr>
<tr>
<td nowrap><img src="assets/review.svg" width="16" alt="">&nbsp;&nbsp;<b>Under review</b> (6)</td>
<td><a href="data/countries/NL.json">Netherlands</a>, <a href="data/countries/PH.json">Philippines</a>, <a href="data/states/US-AZ.json">Arizona</a>, <a href="data/states/US-CT.json">Connecticut</a>, <a href="data/states/US-GA.json">Georgia</a>, <a href="data/states/US-SC.json">South&nbsp;Carolina</a></td>
</tr>
</table>
<!-- /now -->

Each link opens the record for that place, with the date, a summary and the sources.

## Status definitions

<!-- means -->
- **Blocked:** Players there cannot use Roblox, because of a government, a court or a regulator, or because it is not offered.
- **Suing Roblox:** The government or its attorney general has a lawsuit against Roblox that is still open.
- **Restricted:** Roblox works, but with something missing: chat is off for everyone, a government age limit, or a local version only.
- **Settled or lifted:** A lawsuit or investigation ended in an agreement, or a ban ended with no restriction left.
- **Under review:** An official investigation is open, or a government has proposed a ban.
<!-- /means -->

The list covers national governments, US states and their regulators. Lawsuits by families, cities and counties are left out. Rules that Roblox applies worldwide, such as age checks for chat, are left out too.

## Data files

- [`data/all.json`](data/all.json): all records in one file
- [`data/places.csv`](data/places.csv): the same list as a spreadsheet, without the summaries
- [`data/countries`](data/countries): one file per country
- [`data/states`](data/states): one file per US state

Files are named by ISO code, for example `IQ.json` for Iraq and `US-TX.json` for Texas.

## How the checks work

A GitHub Action runs once a day. It checks the 8 records that were checked longest ago, and searches 25 places that have no record.

1. Claude searches the web for the place, in English and in the local language, and returns a status with quotes from its sources.
2. If the status looks different from the record, Claude does a second search without being shown the record or the first result.
3. The code opens each quoted page and checks that the quote is on it.
4. A change is proposed when both searches agree, at least one quote was found on its page, and the sources include a government, a court, Roblox, or two different news outlets. VPN companies, wikis and law firm websites are not counted.
5. The proposed change is posted as an [issue](../../issues?q=is%3Aissue+label%3Astatus) with its sources and a branch. The record changes when a person merges the branch.

If the searches disagree or the sources are too weak, the issue asks for a manual check.

The action also reads [OONI](https://ooni.org) network tests of roblox.com. Places where the tests contradict the record are checked earlier. The tests do not change a status.

## Running a check locally

Requirements: [Node](https://nodejs.org) 24 and a [Claude API key](https://platform.claude.com).

```sh
npm install
export ANTHROPIC_API_KEY=your-key
npm run check -- --only IQ,US-TX
```

The result is written to `.run/result.json`. The data files are not changed. Add `--plan` to list the places a run would check without calling the API.

## Settings

[`config.json`](config.json) sets the model, the maximum cost of a run, and the number of places per run.

On GitHub, the API key is stored as a repository secret named `ANTHROPIC_API_KEY`. A repository variable named `MODEL` overrides the model in `config.json`.

## Corrections

To report an error, [open an issue](../../issues/new) with a link to a source. You can also edit the file in `data` and open a pull request.

## Credits

Maintained by [RTC](https://robloxrtc.com), a Roblox news outlet. RTC is not affiliated with Roblox Corporation.

Map shapes: [Natural Earth](https://www.naturalearthdata.com) and the [US Census Bureau](https://www.census.gov). Network tests: [OONI](https://ooni.org).

## License

The code is under the [MIT License](LICENSE). The data in [`data`](data) and the map image are under [CC BY 4.0](data/LICENSE). When you use them, credit RTC and link to [robloxrtc.com](https://robloxrtc.com). The RTC logo is not covered by either license.
