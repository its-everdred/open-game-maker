# Settings and Admin parity

Each sheet shows the reference from the [pinned full UX export](https://github.com/its-everdred/open-game-maker/tree/b619b7fa492de73c056a94897bc3e02ba515e335/docs/design/ux-canvas), version `1797047536-afb5`, followed by the running app and a pixel diff amplified 3×. The app used a local Better Auth admin session and seeded SQLite records. Chromium ran with software rendering, reduced motion and one device pixel per CSS pixel.

| Artboard | Viewport | Three-up PNG |
| --- | --- | --- |
| Settings | 390 × 844 | [Settings](settings-phone.png) |
| Admin | 390 × 844 | [Admin](admin-phone.png) |
| Users | 390 × 844 | [Users](users-phone.png) |
| UsersInvite | 390 × 844 | [Invite](users-invite-phone.png) |
| UserType | 390 × 844 | [User type](user-type-phone.png) |
| UsersLandscape | 844 × 390 | [Users landscape](users-landscape.png) |
| ProdSettingsLandscape | 844 × 390 | [Settings landscape](settings-landscape.png) |
| ProdSettingsDesktop | 1440 × 900 | [Settings desktop](settings-desktop.png) |
| ProdAdminDesktop | 1440 × 900 | [Admin desktop](admin-desktop.png) |

App-only captures at 820 × 1180 and 1180 × 820 verified the compact header and viewport-width layout for Settings, Admin and Users.

The app incorporates Kevin’s follow-up changes for live canvas version `1797049402-4d98`. [Follow-up canvas note](https://github.com/its-everdred/open-game-maker/issues/2583#issuecomment-7644338797)

## Remaining differences

- **Header.** The compact header hides the GM logo, centers the title, and aligns the 40px Back orb with the 44px Menu orb. Admin and Users keep the adjacent Invite user orb. Settings and Admin keep their approved desktop headers. On Users landscape, the header gets its own row above the sections, the scrollable list and the invite form.
- **Settings.** The Prod pick keeps the approved #2041 inline account, role and view-as controls, text size, touch settings, Resources, Activity, and Sign out. Kevin's rework gives the display-name input a flat fill inside the card. The canvas sketch still shows Sound, Voice, resource meters and Credits. The wide Prod captures use a maker session and the app shows the admin options.
- **Admin.** The Prod pick keeps instance oversight and current sections. The canvas sketch shows people and invites in four tabs. Archived Prod Admin desktop still shows Family and Members, with its title on the right. The previously approved app keeps the title on the left. The local app record has no running build.
- **Users.** Active users and invites share one glossy Glass list card per Kevin's rework. The canvas phone artboard shows a separate Invited card. Live user names, addresses and counts come from the test instance. The Prod selection and Invite orb tones are retained.
- **Invite.** Kevin's rework gives the email input a flat, borderless fill with 42% opacity. The shared Glass pane and Prod role and Send invite tones remain. The archived Prod Invites still shows the retired family flow.
- **User type.** The blue selector spans the sheet. Kevin's rework places Remove user at bottom left and Done at bottom right, shortening the sheet compared to the canvas where those actions stack vertically. The app keeps the removal confirmation and the shell Menu orb.

## Local API flow

The browser flow signed in with a real magic link from the local outbox, opened Admin from the Menu, used the Invite user orb on Admin to open and focus the phone invite form, used the Users orb to focus the draft in landscape, persisted a role change in SQLite, retained the invite email and role during rotation, and verified delivery to the local outbox. Canceling removal preserved the invited user, and confirming removal deleted the allow-list entry.
