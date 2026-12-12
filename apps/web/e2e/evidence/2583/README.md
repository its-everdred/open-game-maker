# Settings and Admin parity

The reference is the [pinned full UX export](https://github.com/its-everdred/open-game-maker/tree/df89524ac1148c529c1c5a35b16363577976710a/docs/design/ux-canvas), version `1797031595-de98`. Each PNG shows the reference, the running app, and the amplified pixel difference, from left to right. The app used a local API with seeded SQLite records. Chromium used software rendering and reduced motion, at one device pixel per CSS pixel.

| Artboard | Viewport | Three-up PNG |
| --- | --- | --- |
| Settings | 390 × 844 | [Settings](settings-phone.png) |
| Admin | 390 × 844 | [Admin](admin-phone.png) |
| Users | 390 × 844 | [Users](users-phone.png) |
| UsersInvite | 390 × 844 | [Invite](users-invite-phone.png) |
| UserType | 390 × 844 | [User type](user-type-phone.png) |
| UsersLandscape | 844 × 390 | [Users landscape](users-landscape.png) |

The export also has the approved production references for [Settings landscape](settings-landscape.png), [Settings desktop](settings-desktop.png), and [Admin desktop](admin-desktop.png). The app and reference are captured at 844 × 390 for landscape and 1440 × 900 for desktop.

## Remaining differences

- **Settings.** The recorded Prod pick keeps the #2041 screen with inline account, role and view-as controls, text size, touch settings, Resources, Activity and Sign out. The canvas sketch shows Sound, Voice, resource meters and Credits. The newer wide Prod references use a maker session. The app capture uses a local admin.
- **Admin.** The recorded Prod pick keeps instance oversight and its current sections. The canvas sketch groups people and invites into four tabs. The archived Prod still predates the removal of Family and Members and the Admin title placement fix. The capture has a local game record with no running build.
- **Users and UsersLandscape.** The running app reserves the fixed logo and Menu strip above the local header. This keeps Back and Invite reachable. The admin list uses the existing Glass row presentation and scrolls on short phones. The instance records determine the rows and counts. The pinned Prod Users still shows a denied session.
- **UsersInvite and UserType.** The app uses the production Glass field, selected segments, action tones and sheet. The blue canvas actions, grouped row rims, full-width role sheet selector and red Remove user text are visible in the reference. The archived Prod Invites still shows the retired family flow, so it cannot verify these instance controls. The review recommendation is to keep the current production components and glossy rims.
