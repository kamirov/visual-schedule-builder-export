# Visual Schedule Builder Export

# Description
This extension allows you to quickly and effortlessly import your Schedule Builder schedules into Google Calendar.

# Installation

If you'd like to contribute, you can clone this repository and upload it as an unpacked extension by navigating to <a href="chrome://extensions">chrome://extensions</a>, enabling Developer Mode, and selecting "Load Unpacked Extension."

Before exporting, enable the Google Calendar API in a Google Cloud project and create an OAuth client for a Chrome extension using the ID shown for your unpacked extension. Replace `your-client-id` in `manifest.json` with the resulting client ID, which ends in `.apps.googleusercontent.com`, then reload the extension. Configure the OAuth consent screen to allow the `https://www.googleapis.com/auth/calendar.app.created` scope and add your Google account as a test user if the app is still in testing.

The OAuth client must use the **Chrome Extension** application type—not Web application or Desktop app—and its **Item ID** must exactly match the unpacked extension ID shown on `chrome://extensions`. An otherwise valid client ID created for a different extension ID will be rejected by Google as `invalid_request`.

If export fails, open the extension's service worker console from `chrome://extensions`. Diagnostic messages are prefixed with `[VSB Export]`; authentication tokens and schedule contents are never logged.

# Usage
<b>Important:</b> You must be signed in to <em>Chrome</em> (not Google) using the account you wish to use.

1. Finalize your schedule in Schedule Builder as usual. The extension will automatically add an "Export" button to the Schedule Builder interface.
![img.png](illustrations/img.png)

---

2. When you are ready, click Export, Then Go!.
![img_1.png](illustrations/img_1.png)
![img_2.png](illustrations/img_2.png)

---

3. A new Google Calendar named **Concordia** will be created and automatically populated with your schedule, including labs, tutorials, and other components.
![img_3.png](illustrations/img_3.png)


Events at Loyola are colored purple, while events at the Sir George Williams campus are colored red. Events with an online, missing, or unrecognized location use the calendar's default color.

Once the schedule has been exported, you can customize it further in Google Calendar by editing details such as colors, titles, or descriptions. You only need to modify the first event in a series to apply changes to all occurrences.

Feel free to email beaudelaire@tutamail.com with any questions or feedback!
