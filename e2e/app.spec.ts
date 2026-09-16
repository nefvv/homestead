import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'

async function navigate(page: Page, name: string) {
  const menu = page.getByRole('button', { name: 'Open navigation' })
  if (await menu.isVisible()) await menu.click()
  await page.getByRole('button', { name, exact: true }).click()
}

async function createAccount(page: Page) {
  await page.getByRole('button', { name: 'Create your private space' }).click()
  await page.getByLabel('Username', { exact: true }).fill('browser_test')
  await page.getByLabel('Password', { exact: true }).fill('browser-test-password-only')
  await page.getByLabel('Confirm password').fill('browser-test-password-only')
  await page.getByRole('button', { name: 'Create private vault' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(
    page.getByRole('heading', { name: 'Your first balance starts the story.' }),
  ).toBeVisible()
}

test('overview renders, charts project, and layouts fit', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await expect(page.locator('.primary-stat .stat-number')).toContainText('48,600')
  await expect(page.getByRole('progressbar', { name: 'Cash deposit progress' })).toHaveAttribute(
    'aria-valuenow',
    '41',
  )
  await expect(page.locator('.recharts-area-curve').first()).toBeVisible()
  await expect(
    page.getByRole('img', { name: 'A modern white home with a garden and large windows' }),
  ).toBeVisible()
  await page.getByLabel('Projection', { exact: true }).check()
  await expect(page.getByText('Deposit goal', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '6M', exact: true }).click()
  await expect(page.getByRole('button', { name: '6M', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.getByLabel('Projection', { exact: true }).uncheck()
  await page.getByRole('button', { name: '1Y', exact: true }).click()
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: info.outputPath('overview.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(
    await page
      .locator('.goal-photo img')
      .evaluate((image) => (image as HTMLImageElement).naturalWidth > 0),
  ).toBe(true)
  const accessibility = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(
    accessibility.violations.map((violation) => ({
      id: violation.id,
      nodes: violation.nodes.map((node) => ({ target: node.target, summary: node.failureSummary })),
    })),
  ).toEqual([])
  await navigate(page, 'Mortgage planner')
  await expect(page.locator('.loan-metrics')).toContainText('90,337')
  await page.getByLabel('Extra monthly repayment').fill('200')
  await expect(page.locator('.interest-saving')).toBeVisible()
  await page.getByLabel('Annual interest rate').fill('0')
  await expect(page.locator('.interest-number')).toContainText('0')
  await page.getByRole('button', { name: 'Save assumptions' }).click()
  await expect(page.getByRole('button', { name: 'Save assumptions' })).toBeDisabled()
  await page.getByRole('button', { name: 'Dismiss notification' }).click()
  const checkbox = page.getByLabel('Assume the loan starts today')
  expect((await checkbox.boundingBox())!.width).toBeLessThan(20)
  await checkbox.check()
  await expect(checkbox).toBeChecked()
  await checkbox.uncheck()
  await page.screenshot({ path: info.outputPath('mortgage.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  if (info.project.name === 'mobile') {
    await page.setViewportSize({ width: 320, height: 740 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    expect(
      await page
        .locator('.mortgage-inputs .checkbox-label')
        .evaluate((label) => label.scrollWidth <= label.clientWidth),
    ).toBe(true)
  }
  expect(errors).toEqual([])
})

test('account saves encrypted data, locks on reload, and rejects wrong passwords', async ({
  page,
}, info) => {
  await page.goto('/')
  await createAccount(page)
  await page.getByRole('button', { name: 'Add balance', exact: true }).first().click()
  await page.getByLabel('Total savings').fill('48500')
  await page.getByLabel('Note').fill('Private balance test')
  await page.getByRole('dialog').getByRole('button', { name: 'Add balance', exact: true }).click()
  await expect(page.locator('.primary-stat .stat-number')).toContainText('48,500')
  const storage = await page.evaluate(() => localStorage.getItem('homestead:v1:browser_test'))
  expect(storage).toContain('ciphertext')
  expect(storage).not.toContain('48500')
  expect(storage).not.toContain('Private balance test')
  expect(storage).not.toContain('browser-test-password-only')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Welcome home.' })).toBeVisible()
  await expect(page.getByText('Private balance test')).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('locked.png'), fullPage: true })
  await page.getByLabel('Password', { exact: true }).fill('wrong-password')
  await page.getByRole('button', { name: 'Unlock vault' }).click()
  await expect(page.getByRole('alert')).toContainText('Unable to unlock')
  await page.getByLabel('Password', { exact: true }).fill('browser-test-password-only')
  await page.getByRole('button', { name: 'Unlock vault' }).click()
  await expect(page.locator('.primary-stat .stat-number')).toContainText('48,500')
  await navigate(page, 'Savings history')
  await page.getByRole('button', { name: /^Edit balance from/ }).click()
  await page.getByLabel('Total savings').fill('50000')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.locator('.history-summary')).toContainText('50,000')
  await page.getByRole('button', { name: /^Delete balance from/ }).click()
  await page.getByRole('button', { name: 'Delete balance', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'No balances yet' })).toBeVisible()
})

test('goal changes and JSON export/import round trip', async ({ page }) => {
  await page.goto('/')
  await navigate(page, 'Goal settings')
  await page.getByLabel('Purchase price', { exact: true }).fill('400000')
  await page.getByLabel('Required cash deposit percentage').fill('30')
  await page.getByRole('button', { name: 'Save goal' }).click()
  await expect(page.locator('.goal-name-row')).toContainText('400,000')
  await expect(page.locator('.insight-band')).toContainText('280,000')
  await navigate(page, 'Savings history')
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await page.getByRole('checkbox').check()
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download JSON' }).click()
  const exported = await pending
  const data = JSON.parse(await readFile((await exported.path())!, 'utf8'))
  expect(data.goal.price).toBe(400000)
  expect(data.entries).toHaveLength(9)
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await page.getByLabel('Choose JSON data file').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":2}'),
  })
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Replace and import' })).toBeDisabled()
  data.goal.name = 'Imported home'
  data.entries = data.entries.slice(0, 3)
  await page.getByLabel('Choose JSON data file').setInputFiles({
    name: 'plan.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  })
  await expect(page.getByRole('heading', { name: 'Imported home' })).toBeVisible()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Replace and import' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('tbody tr')).toHaveCount(3)
  await page.getByLabel('Search balance history').fill('no-matching-note')
  await expect(page.getByRole('heading', { name: 'No matching balances' })).toBeVisible()
})

test('encrypted backups restore and private sessions auto-lock', async ({ page }) => {
  await page.goto('/')
  await createAccount(page)
  await navigate(page, 'Goal settings')
  await page.getByLabel('Goal name').fill('Restored private home')
  await page.getByRole('button', { name: 'Save goal' }).click()
  await navigate(page, 'Export & backup')
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download encrypted backup' }).click()
  const backup = await pending
  const contents = await readFile((await backup.path())!, 'utf8')
  expect(contents).not.toContain('Restored private home')
  await navigate(page, 'Lock your vault')
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click()
  await page.getByLabel('Username').fill('restored_test')
  await page.getByLabel('Backup password').fill('browser-test-password-only')
  await page.getByLabel('Encrypted backup', { exact: true }).setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(contents),
  })
  await page.getByRole('button', { name: 'Restore vault', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Restored private home' })).toBeVisible()
  await page.clock.install()
  await page.getByRole('button', { name: 'Edit goal', exact: true }).click()
  await page.getByRole('button', { name: 'Close dialog' }).click()
  await page.clock.fastForward(600001)
  await expect(page.getByRole('heading', { name: 'Welcome home.' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Restored private home' })).toHaveCount(0)
})

test('remembers this device across a reload, then forgets it after a manual lock', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Create your private space' }).click()
  await page.getByLabel('Username', { exact: true }).fill('remember_test')
  await page.getByLabel('Password', { exact: true }).fill('browser-test-password-only')
  await page.getByLabel('Confirm password').fill('browser-test-password-only')
  await page.getByLabel('Keep me signed in on this device').check()
  await page.getByRole('button', { name: 'Create private vault' }).click()
  await expect(
    page.getByRole('heading', { name: 'Your first balance starts the story.' }),
  ).toBeVisible()

  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'Your first balance starts the story.' }),
  ).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Welcome home.' })).toHaveCount(0)

  await navigate(page, 'Lock your vault')
  await expect(page.getByRole('heading', { name: 'Welcome home.' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Welcome home.' })).toBeVisible()
})

test('imports a Trade Republic CSV as balance history', async ({ page }) => {
  await page.goto('/')
  await createAccount(page)
  await navigate(page, 'Savings history')
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await page.getByRole('button', { name: 'Trade Republic CSV' }).click()
  const csv = [
    'datetime,date,account_type,category,type,asset_class,name,symbol,shares,price,amount,fee,tax,currency,original_amount,original_currency,fx_rate,description,transaction_id,counterparty_name,counterparty_iban,payment_reference,mcc_code',
    '2025-01-01T10:00:00Z,2025-01-01,DEFAULT,CASH,CUSTOMER_INBOUND,,Jamie,,,,1000.00,,,EUR,,,,,tx1,,,,',
    '2025-02-01T10:00:00Z,2025-02-01,DEFAULT,TRADING,BUY,FUND,Fund,IE00,7,91.48,-640.33,-1.00,,EUR,,,,,tx2,,,,',
  ].join('\n')
  await page.getByLabel('Choose Trade Republic CSV file').setInputFiles({
    name: 'transactions.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv),
  })
  await expect(page.getByText('Latest computed balance:')).toBeVisible()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Add to history' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('tbody tr')).toHaveCount(2)
  await expect(page.locator('.history-summary')).toContainText('999')
})
