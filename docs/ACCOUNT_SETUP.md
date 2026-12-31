# Turn on online accounts (free)

Without these steps everything already works: the Secret riff, stars, set lists and recordings are kept on each computer. These steps add the online part: a player can log in on a second computer and keep up to ten recordings in the account. No card is needed anywhere. If a page asks for a card or a paid plan, stop there.

About 20 minutes, once.

## 1. The free project

1. Open [supabase.com/dashboard](https://supabase.com/dashboard) and sign up.
2. Press **New project**. Choose the **Free** plan, the name `unstruck` and a region near your players (Mumbai for India). Supabase makes a database password: keep it for yourself. Unstruck never needs it.
3. Wait until the project is ready.

## 2. The tables

1. Open **SQL Editor** on the left and press **New query**.
2. Paste everything from [account-setup.sql](account-setup.sql) and press **Run**. It says "Success".

## 3. The emails with the code

Supabase itself only sends emails to its own team, two an hour. So Unstruck needs a mailbox to send from. A new Gmail address only for Unstruck costs nothing. Do not use your own: players see this address.

1. Make the new Gmail address. In its [security settings](https://myaccount.google.com/security) turn on 2-Step Verification.
2. Make an [app password](https://myaccount.google.com/apppasswords) with the name `Unstruck`. Google shows 16 letters.
3. In Supabase open [Authentication, SMTP](https://supabase.com/dashboard/project/_/auth/smtp) and turn on custom SMTP:
   - Sender email and Username: the new Gmail address. Sender name: `Unstruck`
   - Host: `smtp.gmail.com`, Port: `465`
   - Password: the 16 letters
4. Open [Email templates](https://supabase.com/dashboard/project/_/auth/templates). Replace the text of both **Magic link or OTP** and **Confirm sign up** with this, and save each:

```html
<h2>Your Unstruck code</h2>
<p style="font-size:28px;letter-spacing:4px"><b>{{ .Token }}</b></p>
<p>Type it into Unstruck to come in. If you did not ask for it, ignore this email.</p>
```

Supabase starts with a limit of 30 emails an hour. That is enough to begin.

## 4. Connect Unstruck

1. In Supabase press **Connect** at the top, or open **Project Settings, API Keys**.
2. Copy the **Project URL** and the **publishable key** (it begins with `sb_publishable_`). Both are made to be public.
3. Put them into `src/account/config.js`.

Never copy a key that begins with `sb_secret_`, the `service_role` key, the database password or the 16 letters into Unstruck or into a chat.

## Good to know

- **A free project goes to sleep after a week without use.** Unstruck keeps working and saves on the computer. To wake it, open the project in Supabase and press **Resume**. Everything that was waiting is saved the next time the player opens Unstruck.
- **It stays free.** A free project is never billed. It has 1 GB for sound files and takes up to 50,000 players a month. Each player can keep ten recordings of up to 5 MB, so the 1 GB can fill up if many players use all of it. Then new recordings stay on the computer.
- The riff is a lock for one computer, like the PIN of a phone. It is never sent online. The email code is what opens an account on another computer.
- To turn accounts off again, empty both values in `src/account/config.js`.
