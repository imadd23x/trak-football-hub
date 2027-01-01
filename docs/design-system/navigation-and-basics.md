# Navigation and basics

The parts of Trak that work the way people already know from other apps. Decided by Imad on 22 and 23 Dec 2026
(TRAK-978). With [Colour and type](colour-and-type.md), [Spacing and corners](spacing-and-corners.md),
[Components](components.md) and [Feedback and loading](feedback-and-loading.md).

## Getting around

A tab bar on a phone and a side rail on a laptop, for every role. Five tabs at most. The laptop frame is in
[Components](components.md) ("Frame").

## Page header and the way back

The same on every role. Pictures: [phone](pictures/page-header-phone.png), [laptop](pictures/page-header-laptop.png).

**On a phone, two headers.**

- **A tab page:** the person's mark (photo, initials or shirt number) and the page name at the left, the bell at the
  right. The mark sits on the same side on every tab and every role.
- **An opened page:** a back chevron with the name of the page it returns to, the title under it, left aligned. The
  page's next step sits at the top right.
- No centred titles. No "Home > …" trail on a phone.

**On a player's tablet held upright** (TRAK-1068). Every page has 640 px of content, as Play It Right's questions. The
page scrolls in its own box and the tab bar has its own strip under it, so the bar never covers the page. Every pop-up is
centred, 640 px wide, never a sheet from the bottom (TRAK-1070).

**On a laptop.**

- The trail sits in the top bar and each part of it is a link, so there is no back arrow.
- The title, its status and the page's buttons share one row that stays in place when the page scrolls.
- One line of facts, then the tabs across the full width.
- A tablet held upright adds a back arrow before the trail.
- The trail stays on one line. A page's own name is cut short with "…" when it doesn't fit; the title says it in full.

**What to use** (TRAK-982). Don't draw a new one.

- A coach page: `PageTop`, with a `CoachTrail` in its `trail` when it's an opened page.
- A coach's match or training: Arc's `PageHeader`.
- A page a parent or a player opened: `FamilyPage`, with the page it returns to in `from`.
- An academy tab page: `ClubHeader`, or `PageTitle` on its own.

## Tabs, segmented controls and chips

Underline tabs switch between a page's sections. A segmented control switches the view of the same content. Chips
filter a list. The pieces are in [Components](components.md).

## Fixed places

- Back sits at the top left.
- Close sits at the top right of a sheet or a pop-up.
- A badge opens in the middle of the screen on every size, a phone too: `BottomSheet`'s `centred` (TRAK-1070).
- My card shows the badges and awards a player has as one row that swipes sideways, newest first; "See all" opens every
  one on `/player/card/badges`, a set to a card (TRAK-1092).
- The main action sits at the foot of a form or a sheet, and at the top right of a page.
- Delete never sits where the main action sits, and asks once before it deletes.

## Standard words

Save, Cancel, Delete, Back, Done, Share, Search, Sign in, Sign out. A pencil edits and a bin deletes. Sentence case
everywhere. A menu or a page has one name on every screen size.

## Forms

The label above the field, the error under the field, one column, and the keyboard that fits the field.

## Familiar patterns

- **Copy the pattern people know.** Sign-in, settings, the calendar and events, attendance, messages and alerts,
  consent, search and filters follow the plain pattern from apps people already use. The pull request names the
  pattern it follows.
- **No hidden actions.** No action sits behind a swipe or a long press alone. A gesture may repeat a control that is
  on the screen.
- **A new pattern for a basic task needs the owner's yes** before anyone builds it, with the reason it beats the
  familiar one.

Trak is original in reports, assessments, objectives, the match plan and its evaluation, the player's card and
badges. Everything else stays plain.

## Settings

One design on every role (Imad, 23 Dec). The clickable mockup is [mockups/settings.html](mockups/settings.html):
open it in a browser and switch the role and the screen at the top. Its names and details are invented.

- **On a phone:** the person's card, then a card of rows (icon, name, current value, chevron). A row opens its own
  page.
- **On a laptop:** the same rows as a list beside the opened row, in one card.
- **One order on every role:** Your details, the role's own rows, Language, Notifications, Calendar, How Trak works,
  Account.
- **The role's own rows:** Club for the coach. Your parent and Appearance (the look picker) for the player.
- **The player's page is called Settings**, not Profile: the player's card is the profile. The parent's stays Profile
  until the parent screens are built.
- **"Who can see your Trak"** is part of the player's How Trak works. It has no card of its own on Settings.
- **A parent's children sit above the rows.** A child opens its own page: squad, position and coach, this parent's
  consent with Withdraw, and the child's login when the parent made it. So there is no Family row and no Consent row.
- **Account is the same on every role:** email, password, sign out, delete.
- "Emails" is called "Notifications". The parent has one Settings page, not two.
- Settings is an opened page for Create: Create is white there.

Built with `SettingsList` and `PersonCard` (`src/components/trak/SettingsList.tsx`). The rows every role has come
from `useSettingsItems` (`src/pages/Settings.tsx`); a role adds its own rows on its own page. A new row goes into
this order, and its page opens at `<the role's Settings>/<row>`.

## Signed-out pages

Sign-in, sign-up and invitation pages use the same header, card, button and status pieces as the rest of Trak. They
are a parent's first screen. TRAK-976.
