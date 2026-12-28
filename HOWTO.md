# How to use Signal DX Logbook

Signal DX Logbook is a Windows logbook. Contacts stay on this computer. This guide is the operator manual for version 1.2.10.

## Install

Run `SignalDX-Logbook-Setup-1.2.10.exe`.

- **Install for me** puts the logbook in your Windows account.
- **Install for anyone who uses this computer** puts it where every account on this PC can open it. Windows asks for administrator approval for that choice.

The logbooks, station settings, and logins are stored for the Windows account that is signed in. They are not copied into the installer.

## Set up the station

Open **Logbook → Settings**, or press `Ctrl+,`.

On **Station**, enter your callsign and Maidenhead grid. Name, state, country, power, radio, and antenna are optional. The grid is what produces beam headings and distance.

These station details are shared by every logbook on this computer. Switching logbooks does not clear them.

## Log a contact

Press **Add QSO** next to Columns, press `Ctrl+N`, or choose **Logbook → Add QSO**. The count beside the QSO total is the number of countries in that view.

Type the callsign and press Enter. The form keeps the band, frequency, mode, and RST from the previous contact. Date and time are UTC. **Now** fills the current UTC date and time.

A new DXCC entity, band, or mode is marked while you type. With a QRZ username and password saved, the form fills name, city, state, grid, country, zones, and IOTA from QRZ. US calls can also fill those details from the FCC record. Fields you type yourself are left alone.

## Work with rows

Click a row to highlight it. The contact does not open.

- **Ctrl+click** adds or removes a contact.
- **Shift+click** highlights a range.
- **Escape** clears the highlight.
- **Right-click** a highlighted row and choose **Edit** to open that contact.
- **Right-click** and choose **Update from QRZ** to fill name, city, state, grid, country, CQ and ITU zones, and IOTA for every highlighted contact.
- **Right-click** and choose **Delete**, or press **Delete**, to remove the highlighted contacts. The logbook asks before anything is removed.

Pairs of rows are tinted light blue. The row you highlighted is a brighter blue.

Drag a column heading to move it. Drag the edge of a heading to change its width. The Flag column shows the flag of each contact's country. The × on a heading hides that column. Order, width, and which columns are visible are remembered the next time the logbook opens.

## More than one logbook

The list on the left is the logbooks on this computer. The one that is open is marked **Default**. New contacts, imports, and lookups go into that logbook, and that logbook opens the next time you start Signal DX Logbook.

Click another name to make it the default. **Rename** changes the name. Double-click a name to rename it in the list. Creating a logbook adds it to the list and leaves the current one open.

**File → Databases** (`Ctrl+L`) is the same list, plus backup and database tools.

## Import and export

**Import** reads ADIF (`.adi`, `.adif`) and ADIX (`.adx`). You can also drop a file on the window, or use **File → Import ADIF or ADIX** (`Ctrl+I`). Contacts already in the open logbook are skipped.

**Export** writes the open logbook. If a search, band, or mode filter is on, only the contacts you are looking at are written.

- **ADIF** is `Ctrl+E`.
- **ADIX** is `Ctrl+Shift+E`.

## QRZ callsign lookup

**Logbook → QRZ** is where the QRZ username and password go. That login is only for callsign lookup.

Highlight one contact or a group, then use the **QRZ** button, **Logbook → QRZ lookup** (`Ctrl+Shift+Q`), or the right-click command **Update from QRZ**.

The logbook API key on that same tab is only for sending the log to QRZ. It is not used for lookup.

## LoTW, eQSL, Club Log, QSL Shack, and QRZ Logbook

Each service has its own tab under **Logbook**. Logins stay on this computer.

A new contact can be sent to eQSL, Club Log, QSL Shack, and QRZ after it is logged. QSL Shack is its own send option. It uses a key and Station ID from Logbook Settings, then Logging Software. To send contacts already in the log, select them and choose **Logbook → Send selected to QSL Shack**, or right-click and choose **Send to QSL Shack**. If QSL Shack also forwards those contacts to QRZ, leave QRZ upload off in this logbook. Export can also write a Cabrillo 3.0 contest file. Sent and received exchange are on the QSO entry, and the contest name and category are chosen when the file is written. Club Log uses an API token from Club Log Settings, then API. The Club Log website password is not used. LoTW can be automatic, or manual. Manual LoTW reminds you to upload when you close the logbook, because LoTW is sensitive to too many uploads. A contact is marked sent only after LoTW lists it. After Upload unsent or Send to LoTW, the logbook stays on a waiting message until LoTW lists the contact. That check can take a couple of minutes. If an automatic LoTW upload does not go out, the logbook shows the reason and offers Send now. To send a contact again, including one already marked sent, select it and choose **Logbook → Send selected to LoTW**, or right-click it and choose **Send to LoTW**.

LoTW upload uses Trusted QSL on this PC. On the LoTW tab, **Find TQSL** locates `tqsl.exe`, and the station location and callsign certificate are read from the Trusted QSL folder on this computer. The private key folder is not read.

LoTW download commands are listed separately:

- Test account
- Upload unsent
- Verify new uploads
- Verify all uploads
- Download new confirmations
- Download all confirmations

Download all uses the full LoTW history. Download new uses the last confirmation the logbook has already seen.

## WSJT-X and other programs

**Logbook → Connections** is where other programs on this computer exchange contacts with the open logbook.

**UDP Receive** listens on port **2333**. In WSJT-X, open File → Settings → Reporting, turn on **N1MM Logger+ Broadcasts**, and set the address to `127.0.0.1` and the port to `2333`. When you log a contact in WSJT-X, it is added to the open logbook.

**UDP Send** is port **2331** at `127.0.0.1`. Each contact you log in Signal DX Logbook is forwarded there.

The two ports have to be different. Passwords and API keys are not sent on either port.

## Awards

**Awards**, or `Ctrl+Shift+A`, shows DXCC and WAS. A green dot is confirmed on that band by paper QSL, LoTW, or eQSL. Amber is worked and not yet confirmed.

## Copies of the log

A copy of each logbook is saved when you close Signal DX Logbook, and again about 20 seconds after a logbook changes. The last 14 copies of each logbook are kept. Restore adds that copy as a new logbook and opens it.

**File → Backup database** writes a copy you choose. **File → Restore database** opens a copy as a new logbook.

**Tools** can check the database, compact it, or remove duplicate contacts. The copy with the most confirmations is the one that is kept.
