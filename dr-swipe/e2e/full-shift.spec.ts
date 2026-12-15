import { test, expect, type Page } from '@playwright/test';

// Full shifts played through the real UI. The answers come from the case
// files the app itself downloads, so the test follows whatever cases the
// shuffle picks. A won shift must credit exactly 3 solved cases: the
// double-payout bug (DEFICIENCIAS A1) slipped past every unit test.

type Answers = { cards: Map<string, string>; questions: Map<string, string> };

function recordAnswers(page: Page): Answers {
  const answers: Answers = { cards: new Map(), questions: new Map() };
  page.on('response', async (response) => {
    if (!/CASE_[^/]*\.json/.test(response.url())) return;
    try {
      const data = await response.json();
      for (const card of data.card_stream ?? []) answers.cards.set(card.card_text.trim(), card.expected_action);
      for (const q of data.boss_fight_triad?.questions ?? []) {
        answers.questions.set((q.question ?? q.q).trim(), q.options[q.correct_index]);
      }
    } catch {
      // Not a case file body we can read; the next response will do.
    }
  });
  return answers;
}

async function openMenu(page: Page) {
  await page.goto('/');
  const skip = page.getByText('— SALTAR TUTORIAL —');
  await skip.waitFor({ timeout: 5000 }).catch(() => {});
  if (await skip.isVisible().catch(() => false)) await skip.click();
  await expect(page.getByRole('button', { name: 'INICIAR GUARDIA', exact: true })).toBeVisible();
}

/** Swipes every card of the current case; returns when the deck is gone. */
async function playTriage(page: Page, answers: Answers, playRight: boolean) {
  for (let i = 0; i < 40; i++) {
    const card = page.locator('[role=article]').last();
    if (!(await card.isVisible().catch(() => false))) return;
    const label = (await card.getAttribute('aria-label')) ?? '';
    const text = label.replace(/^Carta \d+ de \d+: /, '').trim();
    const keep = answers.cards.get(text) === 'keep';
    const accept = playRight ? keep : !keep;
    await page.getByRole('button', { name: accept ? /Aceptar esta carta/ : /Descartar esta carta/ }).click();
    await page.waitForTimeout(450);
  }
}

async function playShockRoom(page: Page, answers: Answers) {
  await expect(page.getByText('Fase Crítica')).toBeVisible({ timeout: 8000 });
  for (let step = 0; step < 6; step++) {
    if (!(await page.getByText('Fase Crítica').isVisible().catch(() => false))) return;
    const question = (await page.locator('h3').first().innerText()).trim();
    const answer = answers.questions.get(question);
    expect(answer, `answer for "${question}"`).toBeTruthy();
    await page.getByRole('button', { name: answer! }).first().click();
    await page.waitForTimeout(1200);
  }
}

async function solvedCases(page: Page): Promise<number> {
  return page.evaluate(() => {
    const raw = localStorage.getItem('dr-swipe-codex');
    return raw ? JSON.parse(raw).state?.stats?.cases_solved ?? 0 : 0;
  });
}

test.describe('Full shift', () => {
  test.setTimeout(180_000);

  test('a won shift plays 3 patients and credits exactly 3 cases', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const answers = recordAnswers(page);
    await openMenu(page);
    await page.getByRole('button', { name: 'INICIAR GUARDIA', exact: true }).click();

    for (let patient = 1; patient <= 3; patient++) {
      await expect(page.getByText(`PACIENTE ${patient} DE 3`)).toBeVisible({ timeout: 10_000 });
      await page.getByRole('button', { name: /INICIAR CONSULTA/ }).click();
      await playTriage(page, answers, true);
      await playShockRoom(page, answers);
      const next = patient < 3 ? new RegExp(`SIGUIENTE PACIENTE \\(${patient + 1}/3\\)`) : /CERRAR GUARDIA/;
      const button = page.getByRole('button', { name: next });
      await expect(button).toBeVisible({ timeout: 10_000 });
      await button.click();
    }

    await expect.poll(() => solvedCases(page), { timeout: 10_000 }).toBe(3);
    expect(errors).toEqual([]);
  });

  test('a shift played all wrong ends in failure and credits no case', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const answers = recordAnswers(page);
    await openMenu(page);
    await page.getByRole('button', { name: 'INICIAR GUARDIA', exact: true }).click();
    await page.getByRole('button', { name: /INICIAR CONSULTA/ }).click();
    await playTriage(page, answers, false);

    // Vitality runs out before the Shock Room: the relief screen offers a
    // substitute intern or ending the shift.
    await expect(page.getByText('Fase Crítica')).not.toBeVisible();
    await expect(page.getByRole('heading', { name: /RELEVO/ })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/VITALIDAD AGOTADA/)).toBeVisible();
    await page.getByRole('button', { name: /terminar turno/i }).click();
    await expect(page.getByRole('heading', { name: /RELEVO/ })).not.toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('button', { name: 'INICIAR GUARDIA', exact: true })).toBeVisible({ timeout: 10_000 });
    expect(await solvedCases(page)).toBe(0);
    expect(errors).toEqual([]);
  });
});
