# kfc-seating-plan

Guest app for KFC RGM FEST 2027. Guests scan a QR code at the venue, search their name and see their table, the way to it on the map, and the agenda.

Plain HTML, CSS and JavaScript, with no build step.

## Run it locally

```
python -m http.server 5173
```

Then open http://localhost:5173

## Change the content

- `data/guests.csv`: guest list with the columns Name, Market, Table (tables 1 to 43)
- `data/event.json`: agenda and places on the map. Set `draft` to `false` when the times are confirmed.

The guests and times in this repo are samples. Do not commit real guest names: this data is public.

The Menu and Photos tabs are switched off. See the note above `TABS` in `app.js` to bring them back.

## Publish

Push changes to `dev`, open a pull request into `main` and merge it with "Create a merge commit". Vercel publishes `main`.
