# Visual Schedule Builder Export

# Description
This extension exports your Concordia Schedule Builder schedule as a portable iCalendar (`.ics`) file that can be imported into Google Calendar and other calendar applications.

# Installation

If you'd like to contribute, you can clone this repository and upload it as an unpacked extension by navigating to <a href="chrome://extensions">chrome://extensions</a>, enabling Developer Mode, and selecting "Load Unpacked Extension."

# Usage

1. Finalize your schedule in Schedule Builder as usual. The extension will automatically add an "Export" button to the Schedule Builder interface.
![img.png](illustrations/img.png)

---

2. When you are ready, click Export, then Go, and download `Concordia.ics`.
![img_1.png](illustrations/img_1.png)
![img_2.png](illustrations/img_2.png)

---

3. In Google Calendar, create or choose a destination calendar. From Settings → Import & Export, import `Concordia.ics` into it.
![img_3.png](illustrations/img_3.png)


The export retains regular and alternating components, recurring schedules, holiday exclusions, locations, and the America/Toronto time zone. You can adjust individual event colors in Google Calendar after importing. No Google account access or OAuth setup is required.

Feel free to email beaudelaire@tutamail.com with any questions or feedback!
