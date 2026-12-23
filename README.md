# Who's got tickets?

NYC shows, and who's going. *bassheads presents.*

People join a group with an invite link, make a profile with a name, avatar and 4-digit PIN, and see their group's plans, ratings and festivals. Anyone with a profile can start a group. In each group, people choose whether to share their plans.

## Set up

1. **Database.** In Supabase, open **SQL Editor**, paste in all of `supabase/schema.sql` and press **Run**. It's safe to run again.
2. **Website.** In this repo, go to **Settings > Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`.

`config.js` holds the Supabase address and *publishable* key, which are meant to be public. Never put a *secret* or *service_role* key in this repo.

## Good to know

- **What's private:** people outside a group can't see its plans. Anyone with a group's invite link can see its members' names and avatars, and can join. The show listings are public.
- **PINs** are stored scrambled, and five wrong tries locks an avatar for 15 minutes. A 4-digit PIN is still only light protection.
- **Forgotten PIN:** the owner of the group they first joined can reset it in Group settings.
- **If the site can't load anyone's plans after a quiet week,** Supabase may have paused the project. Open the Supabase dashboard and resume it.

## Files

| File | What it does |
|---|---|
| `listings.json` | Shows. A daily scan updates it with `build_listings.py` |
| `festivals.json` | Festival dates. `x` means the dates aren't confirmed |
| `index.html`, `styles.css`, `app.js`, `theme.js` | The site |
| `config.js` | Connects the site to Supabase |
| `supabase/schema.sql` | Database tables and privacy rules |
