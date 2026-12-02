# Email code setup

Before using build 12, update both Supabase Authentication email templates: **Confirm sign up** and **Magic link or OTP**. Set each body to:

```html
<h2>Your FREQUENCY sign-in code</h2>
<p>Enter this code in FREQUENCY on the same phone where you started signing in:</p>
<p><strong>{{ .Token }}</strong></p>
<p>If you did not request this code, you can ignore this email. Never share it with anyone.</p>
```

Set the subject to `Your FREQUENCY sign-in code`. Apply templates together with the application release: older deployed clients require the link, so updating templates first breaks their sign-in. No message should include the crew key. This release keeps the existing private QR/key requirement and owner approval; code entry avoids switching browsers but does not implement QR-free key transfer or owner notifications.
