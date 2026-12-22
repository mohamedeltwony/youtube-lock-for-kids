# YouTube Lock for Little Kids

A Chrome extension that gives a young child fixed daily YouTube Kids sessions, and a cheerful waiting page the rest of
the time. A child who cannot read or tell time can see how long is left: the sand runs down while a truck drives past
the stops of the day, such as lunch and nap. Parents keep a password that opens YouTube at any time.

![The picture book: a truck drives past lunch and bed to its garage while the sand runs down](docs/waiting.png)

Three pictures take turns, a new one each day: a picture book, a toy world, and a giant hourglass with the truck inside.

| When it's time | At night |
|---|---|
| ![A big play button beside the toy truck](docs/time-to-watch.png) | ![The truck sleeps in the hourglass at night](docs/night.png) |

The interface is in Egyptian Arabic and runs right to left.

## What it does

- **Locked by default.** YouTube pages go to the waiting page, and YouTube embeds on other sites do not load. If Chrome
  crashes or restarts, it stays locked.
- **Two 20-minute sessions a day**, at 10:00 and 17:00 unless you change them. At the set time a big button appears and
  opens YouTube Kids. Full YouTube stays locked.
- **A gentle end.** A small hourglass sits in the corner of YouTube Kids and grows 5 minutes and 1 minute before the end.
- **A password for parents** opens full YouTube for 15, 30 or 60 minutes, or until Chrome closes.
- **One quiet game a day** while he waits: a digger, a truck wash or colouring. The page picks it; a toy box opens it.
  Games get 20 minutes a day, so videos and games together stay within one hour. There are no points, no ads and no
  reading. A small hourglass shows the time left, and the game ends by itself. The box is put away during a video, for
  ten minutes after one, in the last hour before bed and at night. You can change the minutes, or set 0 for no games.
- **Minutes watched and played today** appear in the extension's panel.
- **Private.** Nothing leaves the browser: no account, analytics or network calls of its own.

## Why these limits

The default of 40 minutes a day sits under the limit for children aged 3 to 4 from the
[World Health Organization](https://www.who.int/news/item/24-04-2019-to-grow-up-healthy-children-need-to-sit-less-and-play-more):
no more than 1 hour, and less is better. The
[Saudi Ministry of Health](https://www.moh.gov.sa/en/healthawareness/educationalcontent/babyhealth/pages/004.aspx)
also gives one hour for preschool children, with an adult. Keep sessions away from meals and from the hour before
bed. These are general guidelines, not medical advice.

The sand and the truck follow the real clock and never stop. A child who comes back sees them move from where he left
them to the present. Motion is slow on purpose: nothing flashes, the waiting page has no
sound, and `prefers-reduced-motion` is respected.

The games follow the same rules. A tap anywhere works, there is nothing to win or lose, soft sounds follow only what the
child does, a new round waits for a tap, and no page lights up to call the child back. They are best played with an adult.

## Browsers

| Browser | Package | Tested |
|---|---|---|
| Chrome, Edge, Brave, Opera, Vivaldi, Arc | `dist/chromium` (the same as `extension/`) | Chrome: 51 of 51 checks (Brave: version 1.0) |
| Firefox 140 or later | `dist/firefox` | Firefox 162: 47 of 47 checks (restart checks cannot run on a temporary install) |
| Safari | Not supported | |
| Phones and tablets | Not possible: Chrome and Safari there do not run extensions | |

Build both packages with `npm run build`. It writes them, and a zip of each, to `dist/`.

## Install in Chrome, Edge, Brave, Opera, Vivaldi or Arc

The extension is not in an extension store, so you load it yourself.

1. Run `npm run build`, or download this repository, and keep the `dist/chromium` (or `extension`) folder on your
   computer's internal disk.
2. Open the extensions page: `chrome://extensions`, `edge://extensions`, `brave://extensions`, `opera://extensions`
   or `vivaldi://extensions`. Turn on **Developer mode**.
3. Choose **Load unpacked** and select the folder.
4. Choose a password on the page that opens.
5. Under **Details**, turn on **Allow in Incognito** (or **InPrivate**).
6. Use your password to set up `youtubekids.com` once, and check a video plays.

## Install in Firefox

Firefox keeps an unsigned extension only until it closes, so for daily use it must be signed by Mozilla. Signing is
free and the extension does not become public.

1. Sign in at [addons.mozilla.org](https://addons.mozilla.org/developers/) and choose **Submit a New Add-on**.
2. Choose **On your own** and upload `dist/youtube-lock-firefox-1.2.0.zip`.
3. When the automatic review finishes, download the signed `.xpi` file and open it in Firefox.
4. Choose a password on the page that opens.
5. In `about:addons`, open the extension and set **Run in Private Windows** to **Allow**.
6. Use your password to set up `youtubekids.com` once, and check a video plays.

To try it without signing, open `about:debugging`, choose **This Firefox**, then **Load Temporary Add-on**, and select
`dist/firefox/manifest.json`. It is removed when Firefox quits.

Install it in a browser profile just for your child: it also blocks YouTube embeds on other sites, which can get in the
way of your own work. The steps are also in Arabic in [INSTALL-ar.md](INSTALL-ar.md).

## Limits

This suits small children, and it is not a security product.

- It covers one browser profile. Other browsers, profiles, tablets and phones are untouched.
- Anyone can turn it off on the browser's extensions page. For older children, use Family Link or Screen Time.
- A forgotten password means removing and reinstalling the extension.
- A video stops mid-way when a session ends.

## Development

No dependencies. `extension/` is the source; `npm run build` writes the per-browser packages. Tests need Node 22 and,
for the end-to-end ones, the browser on a Mac.

```bash
npm test
```

```bash
node tests/e2e.mjs /tmp/lock-profile /tmp/lock-shots
```

```bash
BROWSER="/Applications/Brave Browser.app/Contents/MacOS/Brave Browser" node tests/e2e.mjs /tmp/brave-profile
```

```bash
npm run build && BROWSER_KIND=firefox node tests/e2e.mjs /tmp/firefox-profile
```

```bash
node tests/states.mjs /tmp/states-profile /tmp/states-shots book screens
```

## Licence

The code is under the [MIT licence](LICENSE). The bundled Baloo Bhaijaan 2 font is under the
[SIL Open Font License](extension/fonts/OFL.txt). The pictures and background loops in `extension/art/` were made with
Google Gemini image and video models; the sand is drawn in code.

Not affiliated with or endorsed by YouTube or Google. YouTube is a trademark of Google LLC.
