import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// TRAK-142: the repository copies of the four Supabase Auth email templates.
// They are pasted into the dashboard by hand, so a stale copy is a live risk:
// a one-click {{ .ConfirmationURL }} is the link Microsoft's scanner used up
// before families could sign in (TRAK-107). Go evaluates actions inside HTML
// comments too (ce429c2), so "anywhere in the file" means anywhere.

const DIR = join(__dirname, '..', '..', 'email-templates')
const read = (name: string) => readFileSync(join(DIR, name), 'utf8')

const CODE_EMAILS = [
  { file: 'invite-parent.html', type: 'invite' },
  { file: 'magic-link.html', type: 'magiclink' },
  { file: 'reset-password.html', type: 'recovery' },
] as const

describe('email templates: nothing a link scanner can use up', () => {
  for (const name of ['invite-parent.html', 'magic-link.html', 'reset-password.html', 'confirm-signup.html']) {
    it(`${name} has no {{ .ConfirmationURL }} and no /auth/continue, even in a comment`, () => {
      const html = read(name)
      expect(html).not.toMatch(/\{\{-?\s*\.ConfirmationURL/)
      expect(html).not.toContain('/auth/continue')
    })
  }

  for (const { file, type } of CODE_EMAILS) {
    it(`${file} shows the code and links only to /auth/code?type=${type}`, () => {
      const html = read(file)
      expect(html).toContain('{{ .Token }}')
      expect(html).not.toMatch(/\.TokenHash/)
      const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map(m => m[1])
      expect(hrefs.length).toBeGreaterThan(0)
      for (const href of hrefs) {
        expect(href.startsWith(`{{ .SiteURL }}/auth/code?type=${type}&`)).toBe(true)
      }
    })
  }

  it('confirm-signup.html keeps its separate /auth/confirm flow (TRAK-117)', () => {
    const html = read('confirm-signup.html')
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map(m => m[1])
    expect(hrefs.length).toBeGreaterThan(0)
    for (const href of hrefs) {
      expect(href.startsWith('{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}')).toBe(true)
    }
  })

  it('magic-link.html names the child and the academy for a second child (TRAK-118)', () => {
    const html = read('magic-link.html')
    // Both guardian branches (invited_as set, and an older invitation without it).
    expect(html.split('{{ .Data.academy_name }} has added {{ .Data.child_first_name }} to Trak').length - 1).toBe(2)
    expect(html).toContain('Sign in with the code below to approve {{ .Data.child_first_name }}. Nothing about')
  })

  it('invite-parent.html says which child invited a parent, and keeps the consent promise (Kostas, 21 Oct)', () => {
    const html = read('invite-parent.html')
    expect(html).toContain('{{ else if eq (printf "%v" .Data.invited_by) "player" }}')
    expect(html).toContain('has invited you to Trak as their parent or guardian.')
    expect(html).toContain('{{ if .Data.player_first_name }}{{ .Data.player_first_name }}{{ else }}Your child{{ end }}')
    expect(html.split("The coach can't record anything until you approve it, and you can withdraw at any time.").length - 1).toBe(2)
    expect(html).toContain('gave Trak this email address.')
  })

  it('reset-password.html and confirm-signup.html look like the others: one TRAK wordmark, "Trak" in the words (Kostas, 21 Oct)', () => {
    for (const name of ['reset-password.html', 'confirm-signup.html']) {
      const html = read(name).replace(/<!--[\s\S]*?-->/g, '')
      expect(html.match(/TRAK/g)).toHaveLength(1)
      expect(html).toContain('To keep Trak emails out of spam, add <strong>noreply@trakfootball.com</strong> to your contacts.')
    }
  })

  it('every template is plain ASCII, so a stripped charset cannot turn symbols into mojibake', () => {
    for (const name of ['invite-parent.html', 'magic-link.html', 'reset-password.html', 'confirm-signup.html']) {
      const nonAscii = [...read(name)].filter(ch => ch.charCodeAt(0) > 0x7e)
      expect(nonAscii).toEqual([])
    }
  })

  // TRAK-412: an account whose language is Greek reads the reset and the plain sign-in code in Greek; everyone else
  // reads the English, unchanged. Invitations stay English (consent wording, TRAK-22).
  // The screen's language rides on the link back (src/lib/email-language.ts); with no ?lang, the account's language.
  const greekWhen = (link: string) => `or (eq (printf "%v" .RedirectTo) "${link}?lang=el") (and (eq (printf "%v" .Data.language) "el") (ne (printf "%v" .RedirectTo) "${link}?lang=en"))`
  const RESET_GREEK = `{{ if ${greekWhen('https://trakfootball.com/reset-password')} }}`
  const SIGN_IN_GREEK = `{{ if and (${greekWhen('https://trakfootball.com/parent-invite')}) (ne (printf "%v" .Data.invited_by) "player") (not .Data.child_first_name) }}`
  it('SUBJECTS.md picks the language exactly as the templates do', () => {
    const subjects = read('SUBJECTS.md')
    expect(subjects).toContain(`\`${RESET_GREEK}Επαναφορά κωδικού πρόσβασης{{ else }}Reset your password{{ end }}\``)
    expect(subjects).toContain(`\`${SIGN_IN_GREEK}Σύνδεση στο Trak{{ else }}Sign in to Trak{{ end }}\``)
  })
  const greekWords = (html: string) => html.replace(/&#x([0-9A-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
  it('reset-password.html: Greek for language el, the English word for word otherwise', () => {
    const html = read('reset-password.html')
    const [before, rest] = html.split(RESET_GREEK)
    expect(rest).toBeDefined()
    const [greek, english] = rest.split('{{ else }}')
    expect(greekWords(greek)).toContain('Λάβαμε αίτημα επαναφοράς του κωδικού πρόσβασης για τον λογαριασμό σας στο Trak.')
    expect(greek).toContain('{{ .Token }}')
    expect(english).toContain('We received a request to reset the password for your Trak account.')
    expect(english).toMatch(/\{\{ end \}\}\n<\/td><\/tr><\/table>/)
    expect(before).toContain('>TRAK</p>')
  })

  it('magic-link.html: Greek only for a plain sign-in, never for an invitation', () => {
    const html = read('magic-link.html')
    const cond = SIGN_IN_GREEK
    expect(html.split(cond)).toHaveLength(2)
    const greek = html.split(cond)[1].split('{{ else }}')[0]
    expect(greekWords(greek)).toContain('Σύνδεση στο Trak')
    expect(greek).not.toContain('.Data.child_first_name')
    expect(html).toContain('>Sign in to Trak</p>')
  })

  it('every {{ if }} has its {{ end }}', () => {
    for (const name of ['invite-parent.html', 'magic-link.html', 'reset-password.html', 'confirm-signup.html']) {
      const html = read(name)
      expect(html.match(/\{\{-?\s*if /g)?.length ?? 0, name).toBe(html.match(/\{\{-?\s*end\s*-?\}\}/g)?.length ?? 0)
    }
  })
})
