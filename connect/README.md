# Connections

All three are optional. Add them in Buyer Desk under Settings.

## Gmail: send approved emails and read replies

1. Open https://console.cloud.google.com and create a **new** project for Buyer Desk.
2. Search for **Gmail API** and press Enable.
3. Open **Google Auth Platform**, press Get started, choose **External**, and fill in the app name and your email.
4. Under **Audience**, leave it in Testing and add the Gmail address you send from as a test user.
5. Under **Data access**, add the scopes `gmail.send` and `gmail.readonly`.
6. Under **Clients**, create a client of type **Web application**. Under Authorised JavaScript origins add `https://sunnychoby-beep.github.io`.
7. Copy the client ID into Settings, press Save, then Connect Gmail. Google shows a warning that the app is not verified, because it is your own app in testing.

Buyer Desk never sees your password. Gmail access lasts about an hour, so you connect again when you return. Google must review the app before it can be used by people who are not on your test list.

Send from a separate domain rather than your main business address, and start with about 10 emails a day.

## Seen tracking: who opened your email

1. Make a free account at https://dash.cloudflare.com and create a **Worker**. Replace its code with `tracker-worker.js` and deploy.
2. Create a **KV namespace** and bind it to the Worker with the name `SEEN`.
3. In the Worker's settings add a **secret** named `KEY` with a long random value.
4. Put the Worker address and the same key into Settings.

Opens are a close guess. Some email apps load images by themselves, and others block them.

## Email checking

Create an API key at https://www.reoon.com and paste it into Settings. It is used through the engine on your computer. Without it, Buyer Desk checks only that the domain can receive email.

## Email finder (Hunter)

Optional. Create a key at https://hunter.io and paste it under Settings, Email finder. It is used through the engine on your computer when Claude finds no published address. It needs the company's website.
