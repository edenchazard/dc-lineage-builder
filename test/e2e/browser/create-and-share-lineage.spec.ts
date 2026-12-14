import type { Locator, Page } from '@playwright/test';
import { expect, test } from '@nuxt/test-utils/playwright';

async function addAncestorsToFourGenerations(page: Page) {
  const root = page.locator('.lineage-root > .tile-container');
  const generationCount = page.locator('.generation-counter .generation');
  let branch = root;

  for (let generation = 1; generation < 4; generation += 1) {
    await branch.getByRole('button', { name: 'Add ancestors' }).click();
    if (generation < 3) {
      branch = branch.locator(':scope > ul.tile-parents > li').first();
    }
  }

  await expect(generationCount).toHaveCount(4);
}

function getFourGenerationNodes(page: Page) {
  const root = page.locator('.lineage-root > .tile-container');
  const parent = (node: Locator, index: number) =>
    node.locator(':scope > ul.tile-parents > li').nth(index);
  const maleParent = parent(root, 0);
  const maleGrandparent = parent(maleParent, 0);
  const males = [root, maleParent, maleGrandparent, parent(maleGrandparent, 0)];
  const females = [
    parent(root, 1),
    parent(maleParent, 1),
    parent(maleGrandparent, 1),
  ];

  return { root, males, females, all: [...males, ...females] };
}

function portrait(node: Locator) {
  return node.locator(':scope > .tile > .dragon-breed-picker-button .imgbox');
}

function label(node: Locator) {
  return node.locator(':scope > .tile > .label-block');
}

async function expectSelection(
  page: Page,
  selected: Locator[],
  unselected: Locator[],
) {
  await expect(page.locator('#selection-apply-count')).toHaveText(
    new RegExp(`^${selected.length}(?:selected)?$`),
  );

  for (const node of selected) {
    await expect(portrait(node)).toHaveClass(/selected/);
  }
  for (const node of unselected) {
    await expect(portrait(node)).not.toHaveClass(/selected/);
  }

  if (selected.length > 0 && unselected.length > 0) {
    const selectedBackground = await portrait(selected[0]!).evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    );
    const unselectedBackground = await portrait(unselected[0]!).evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    );
    expect(selectedBackground).not.toBe(unselectedBackground);
  }
}

async function unselectAll(page: Page, nodes: Locator[]) {
  await page.getByRole('button', { name: 'Unselect all' }).click();
  await expectSelection(page, [], nodes);
}

async function selectCriterion(page: Page, name: string) {
  await page.getByRole('button', { name: 'More options' }).click();
  await page.getByRole('menuitem', { name }).click();
}

test('create, select, manipulate, share, import, edit, and reshare a four-generation lineage', async ({
  page,
  goto,
}) => {
  test.slow();
  const generationCount = page.locator('.generation-counter .generation');
  const rootNode = page.locator('.lineage-root > .tile-container');
  const saveDialog = page.locator('#dialog-generate');
  const linkInput = saveDialog.locator('input[readonly]');

  await test.step('create a four-generation lineage', async () => {
    // Mock dragcave images.
    await page.route('https://dragcave.net/image/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
          'base64',
        ),
      }),
    );

    await goto('/', { waitUntil: 'hydration' });
    await page.localStorage.setItem('inviteDismissed', 'true');
    await addAncestorsToFourGenerations(page);
  });

  await test.step('manipulate labels, breeds, and parents', async () => {
    const { root, males, females } = getFourGenerationNodes(page);
    const originalMaleCodes = await Promise.all(
      males.map(async (node) => (await label(node).innerText()).slice(1, -1)),
    );
    const originalFemaleLabels = await Promise.all(
      females.map((node) => label(node).innerText()),
    );

    await page.getByRole('button', { name: 'Select all males' }).click();
    await expectSelection(page, males, females);

    // Labels actions operate on the selected males, not their female relatives.
    await page.getByRole('button', { name: 'Show Names' }).click();
    for (const node of males) await expect(label(node)).toHaveClass(/name/);
    for (const node of females) await expect(label(node)).toHaveClass(/code/);
    const originalMaleNames = await Promise.all(
      males.map((node) => label(node).innerText()),
    );

    await page.getByRole('button', { name: 'Randomise Visible Label' }).click();
    for (const [index, node] of males.entries()) {
      await expect(label(node)).toHaveClass(/name/);
      await expect(label(node)).not.toHaveText(originalMaleNames[index]!);
    }
    for (const [index, node] of females.entries()) {
      await expect(label(node)).toHaveText(originalFemaleLabels[index]!);
    }

    await page.getByRole('button', { name: 'Display Codes' }).click();
    for (const [index, node] of males.entries()) {
      await expect(label(node)).toHaveClass(/code/);
      await expect(label(node)).toHaveText(`(${originalMaleCodes[index]})`);
    }

    // Breed assignment changes only the currently selected male dragons.
    await page
      .locator('#selection-apply-breed')
      .selectOption({ label: 'Albino' });
    for (const node of males) {
      await expect(
        node.locator(':scope > .tile > .dragon-breed-picker-button .label'),
      ).toHaveText('Albino');
    }
    for (const node of females) {
      await expect(
        node.locator(':scope > .tile > .dragon-breed-picker-button .label'),
      ).toHaveText('Placeholder');
    }

    // Adding parents to selected males extends the deepest selected branch.
    const deepestMale = males[3]!;
    await expect(
      deepestMale.getByRole('button', { name: 'Add ancestors' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Add Parents' }).click();
    await expect(generationCount).toHaveCount(5);
    await expect(
      deepestMale.getByRole('button', { name: 'Remove ancestors' }),
    ).toBeVisible();

    const rootMaleParent = root.locator(':scope > ul.tile-parents > li').nth(0);
    const rootFemaleParent = root
      .locator(':scope > ul.tile-parents > li')
      .nth(1);
    const parentCodesBeforeSwitch = await Promise.all([
      label(rootMaleParent).innerText(),
      label(rootFemaleParent).innerText(),
    ]);
    await page
      .getByRole('toolbar')
      .getByRole('button', { name: 'Switch Parents' })
      .click();
    await expect(label(rootMaleParent)).toHaveText(parentCodesBeforeSwitch[1]!);
    await expect(label(rootFemaleParent)).toHaveText(
      parentCodesBeforeSwitch[0]!,
    );

    // Deleting ancestors from the selected root removes the whole branch;
    // adding them again restores exactly one parent generation.
    await page
      .getByRole('toolbar')
      .getByRole('button', { name: 'Delete Parents And Ancestors' })
      .click();
    await expect(generationCount).toHaveCount(1);
    await expectSelection(page, [root], []);

    await page.getByRole('button', { name: 'Add Parents' }).click();
    await expect(generationCount).toHaveCount(2);
    const recreatedMaleParent = root
      .locator(':scope > ul.tile-parents > li')
      .nth(0);
    const recreatedFemaleParent = root
      .locator(':scope > ul.tile-parents > li')
      .nth(1);
    const recreatedParentCodes = await Promise.all([
      label(recreatedMaleParent).innerText(),
      label(recreatedFemaleParent).innerText(),
    ]);

    await page
      .getByRole('toolbar')
      .getByRole('button', { name: 'Switch Parents' })
      .click();
    await expect(label(recreatedMaleParent)).toHaveText(
      recreatedParentCodes[1]!,
    );
    await expect(label(recreatedFemaleParent)).toHaveText(
      recreatedParentCodes[0]!,
    );

    // The destructive toolbar checks leave a two-generation tree. Rebuild it
    // to four generations so the saved lineage keeps the existing coverage.
    await page
      .getByRole('toolbar')
      .getByRole('button', { name: 'Delete Parents And Ancestors' })
      .click();
    await expect(generationCount).toHaveCount(1);
    await addAncestorsToFourGenerations(page);
    await unselectAll(page, getFourGenerationNodes(page).all);
  });

  await test.step('select and manipulate using the mass selection tools', async () => {
    const { root, males, females, all } = getFourGenerationNodes(page);

    // Give the selection criteria mixed values to distinguish between.
    await root
      .locator(':scope > .tile')
      .getByRole('button', { name: 'Switch label' })
      .click();

    await page.getByRole('button', { name: 'Select all males' }).click();
    await expectSelection(page, males, females);

    // Applying a breed affects the selected males only, leaving females as
    // placeholders for the placeholder selection criterion below.
    await page
      .locator('#selection-apply-breed')
      .selectOption({ label: 'Albino' });
    for (const node of males) {
      await expect(
        node.locator(':scope > .tile > .dragon-breed-picker-button .label'),
      ).toHaveText('Albino');
    }
    for (const node of females) {
      await expect(
        node.locator(':scope > .tile > .dragon-breed-picker-button .label'),
      ).toHaveText('Placeholder');
    }
    await expectSelection(page, males, females);
    await unselectAll(page, all);

    await page.getByRole('button', { name: 'Select all females' }).click();
    await expectSelection(page, females, males);
    await unselectAll(page, all);

    await selectCriterion(page, 'All with code');
    await expectSelection(
      page,
      all.filter((node) => node !== root),
      [root],
    );
    await unselectAll(page, all);

    await selectCriterion(page, 'All with name');
    await expectSelection(
      page,
      [root],
      all.filter((node) => node !== root),
    );
    await unselectAll(page, all);

    await selectCriterion(page, 'All with placeholder');
    await expectSelection(page, females, males);
    await unselectAll(page, all);
  });

  await test.step('try to save a lineage that doesn\'t pass validation', async () => {
    const rootCodeInput = rootNode.locator(':scope > .tile > input.code-block');
    await rootCodeInput.fill('ABCDEFGHIJ');
    await rootCodeInput.press('Enter');
    await page.getByRole('button', { name: 'Get Link' }).click();
    await expect(page.locator('#dialog-generate')).toBeVisible();
    await expect(page.locator('#dialog-generate .dialog-main')).toHaveText(/Sorry, an error has occurred while saving the lineage/);
    // set it back to a good code after closing the modal
    await page.locator('#dialog-generate .dialog-close').click();
    await rootCodeInput.fill('goodc');
    await rootCodeInput.press('Enter');
  });

  const firstLink =
    await test.step('save and copy the share link', async () => {
      const firstSaveResponse = page.waitForResponse(
        (response) =>
          response.request().method() === 'POST' &&
          new URL(response.url()).pathname.endsWith('/api/lineage'),
      );
      await page.getByRole('button', { name: 'Get Link' }).click();
      const firstSave = await firstSaveResponse;
      expect(firstSave.status(), await firstSave.text()).toBe(201);
      await expect(saveDialog).toBeVisible();

      await expect(linkInput).toHaveValue(/\/view\/[a-f0-9]{40}$/);
      const link = await linkInput.inputValue();

      await saveDialog
        .getByRole('button', { name: 'Copy lineage link' })
        .click();

      await expect(saveDialog.getByText('Copied!')).toBeVisible();

      await expect
        .poll(() => page.evaluate(() => navigator.clipboard.readText()))
        .toBe(link);

      return link;
    });

  await test.step('open the share link and import into the editor', async () => {
    await goto(firstLink, { waitUntil: 'hydration' });
    await expect(page.locator('#options')).toBeVisible();
    await expect(generationCount).toHaveCount(4);

    await page.getByRole('link', { name: 'Import into editor' }).click();
    await expect(page).toHaveURL(/\?template=[a-f0-9]{40}$/);
    await expect(generationCount).toHaveCount(4);
  });

  await test.step('change slightly and resave', async () => {
    // The saved root is displaying its name, so this edit changes the name.
    const rootLabel = rootNode.locator(':scope > .tile > .label-block');
    await rootLabel.click();
    const nameInput = rootNode.locator(':scope > .tile > textarea.label-block');
    await nameInput.fill('ABCDE');
    await nameInput.press('Enter');
    await expect(rootLabel).toHaveText('ABCDE');

    const secondSaveResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        new URL(response.url()).pathname.endsWith('/api/lineage'),
    );
    await page.getByRole('button', { name: 'Get Link' }).click();
    const secondSave = await secondSaveResponse;
    expect(secondSave.status(), await secondSave.text()).toBe(201);
    await expect(saveDialog).toBeVisible();
    await expect(linkInput).toHaveValue(/\/view\/[a-f0-9]{40}$/);
    const secondLink = await linkInput.inputValue();

    expect(secondLink).not.toBe(firstLink);
  });
});
