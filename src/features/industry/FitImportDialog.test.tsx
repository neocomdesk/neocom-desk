import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import type { BlueprintCatalog, BlueprintCatalogEntry } from './blueprintCatalog';
import { FitImportDialog } from './FitImportDialog';

vi.mock('@/features/market/appraisalData', () => ({
  loadAppraisalCatalogue: () =>
    Promise.resolve(new Map([['tritanium', { typeId: 34, name: 'Tritanium' }]])),
}));

const BUZZARD_BP = 11194;
const BUZZARD = 11192;

function bpEntry(
  blueprintTypeID: number,
  productTypeID: number,
  productName: string
): BlueprintCatalogEntry {
  return {
    blueprintTypeID,
    blueprint: {
      name: `${productName} Blueprint`,
      time: 100,
      materials: [],
      products: [{ typeID: productTypeID, quantity: 1 }],
      skills: [],
      activity: 'manufacturing',
    },
    productTypeID,
    productName,
    productNameLower: productName.toLowerCase(),
  };
}

const ENTRIES = [bpEntry(BUZZARD_BP, BUZZARD, 'Buzzard')];

const CATALOG: BlueprintCatalog = {
  entries: ENTRIES,
  byBlueprintTypeID: new Map(ENTRIES.map((e) => [e.blueprintTypeID, e])),
  byProductTypeID: new Map(ENTRIES.map((e) => [e.productTypeID as number, e])),
  typesById: {
    [BUZZARD]: { name: 'Buzzard', groupID: 830, volume: 19400 },
    2000: { name: 'Sisters Core Probe Launcher', groupID: 481, volume: 5 },
  },
};

const FIT_TEXT = '[Buzzard, Scout]\n\nSisters Core Probe Launcher';

describe('FitImportDialog — initialText', () => {
  it('pre-fills the textarea and shows the preview at once', () => {
    render(
      <FitImportDialog
        catalog={CATALOG}
        ownedBlueprints={[]}
        onApply={vi.fn()}
        onClose={vi.fn()}
        initialText={FIT_TEXT}
      />
    );
    expect(screen.getByLabelText(/item list/i)).toHaveValue(FIT_TEXT);
    expect(screen.getByText('Buzzard x1')).toBeInTheDocument();
    expect(screen.getByText('Sisters Core Probe Launcher x1')).toBeInTheDocument();
  });

  it('updates the preview as the text changes', async () => {
    render(
      <FitImportDialog
        catalog={CATALOG}
        ownedBlueprints={[]}
        onApply={vi.fn()}
        onClose={vi.fn()}
        initialText={FIT_TEXT}
      />
    );
    fireEvent.change(screen.getByLabelText(/item list/i), {
      target: { value: '[Buzzard, Scout]' },
    });
    await waitFor(() =>
      expect(screen.queryByText(/Sisters Core Probe Launcher/)).not.toBeInTheDocument()
    );
  });

  it('opens empty with no preview when nothing seeded it', () => {
    render(
      <FitImportDialog catalog={CATALOG} ownedBlueprints={[]} onApply={vi.fn()} onClose={vi.fn()} />
    );
    expect(screen.getByLabelText(/item list/i)).toHaveValue('');
    expect(screen.queryByText(/Buzzard/)).not.toBeInTheDocument();
  });
});

describe('FitImportDialog — result', () => {
  function paste(value: string) {
    fireEvent.change(screen.getByLabelText(/item list/i), { target: { value } });
  }

  it('announces the plan count', async () => {
    render(
      <FitImportDialog catalog={CATALOG} ownedBlueprints={[]} onApply={vi.fn()} onClose={vi.fn()} />
    );
    paste('[Buzzard, Scout]');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/1 plan/));
  });

  it('separates unknown names from items with no blueprint', async () => {
    render(
      <FitImportDialog catalog={CATALOG} ownedBlueprints={[]} onApply={vi.fn()} onClose={vi.fn()} />
    );
    paste('Tritanium 5\nDamge Controll\nBuzzard\t1.5');
    const unknown = await screen.findByRole('list', { name: 'Not a recognised item' });
    expect(unknown).toHaveTextContent('Damge Controll');
    expect(screen.getByRole('list', { name: 'No blueprint' })).toHaveTextContent('Tritanium x5');
    expect(screen.getByRole('list', { name: "Couldn't read" })).toHaveTextContent('Line 3');
  });

  it('marks the lines it cannot read or recognise', async () => {
    render(
      <FitImportDialog catalog={CATALOG} ownedBlueprints={[]} onApply={vi.fn()} onClose={vi.fn()} />
    );
    paste('Tritanium 5\nDamge Controll\nBuzzard\t1.5');
    await screen.findByRole('list', { name: 'Not a recognised item' });
    const marked = [...document.querySelectorAll('li[data-error]')].map((li) => li.textContent);
    expect(marked).toEqual(['2', '3']);
    expect(screen.getByRole('list', { name: 'Not a recognised item' })).toHaveTextContent(
      'Line 2: Damge Controll'
    );
  });

  it('hands the shown group name to onApply', async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(
      <FitImportDialog catalog={CATALOG} ownedBlueprints={[]} onApply={onApply} onClose={vi.fn()} />
    );
    paste('[Buzzard, Scout]');
    expect(await screen.findByText('Scout — Buzzard')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create 1 plan' }));
    expect(onApply).toHaveBeenCalledWith(expect.anything(), 'Scout — Buzzard');
  });
});

describe('FitImportDialog — discard', () => {
  it('asks before Escape drops a pasted fit, and closes silently when empty', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <FitImportDialog catalog={CATALOG} ownedBlueprints={[]} onApply={vi.fn()} onClose={onClose} />
    );
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByLabelText(/item list/i), { target: { value: FIT_TEXT } });
    await user.keyboard('{Escape}');
    expect(screen.getByText('Discard what you typed?')).toBeInTheDocument();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('FitImportDialog — blueprint copies', () => {
  it('previews the number of copies pasted beside the total runs on the held ones', () => {
    const copy = {
      item_id: 1,
      type_id: BUZZARD_BP,
      location_id: 1,
      location_flag: 'Hangar',
      quantity: -2,
      material_efficiency: 0,
      time_efficiency: 0,
      runs: 5,
    };
    render(
      <FitImportDialog
        catalog={CATALOG}
        ownedBlueprints={[copy, { ...copy, item_id: 2 }]}
        onApply={vi.fn()}
        onClose={vi.fn()}
        initialText={'Buzzard Blueprint\nBuzzard Blueprint'}
      />
    );
    expect(screen.getByText('Buzzard x2')).toBeInTheDocument();
    expect(screen.getByText('10 runs')).toBeInTheDocument();
  });
});
