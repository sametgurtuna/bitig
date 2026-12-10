import type { BitigSnippet, SnippetVariable } from '../../shared/snippetTypes';
import { DEFAULT_SNIPPETS } from '../../shared/snippetTypes';
import type { MessageKey } from '../../shared/i18n/en';
import { en } from '../../shared/i18n/en';
import { fuzzyScore } from './fuzzy';
import type { TabStore } from './tabs';
import { ModalShell, button, emptyState, searchField, setButtonContent } from './modal';
import { t } from './i18n';

type ModalView = 'list' | 'form' | 'editor';

const CATEGORIES: BitigSnippet['category'][] = ['Docker', 'Git', 'Media', 'System', 'Web & Network', 'Kubernetes', 'General'];
const BUILTIN_IDS = new Set(DEFAULT_SNIPPETS.map((s) => s.id));
const VARIABLE_PATTERN = /\{\{([a-zA-Z0-9_-]+)\}\}/g;

/**
 * Betik (Ctrl+Shift+B): parametrik komut sablonlari. Degiskenler icin form
 * uretir, canli onizleme gosterir ve komutu aktif terminale gonderir.
 *
 * Yerlesik sablonlarin ad/aciklama/etiketleri kimliklerine gore sozlukten
 * gosterilir: snippets.json'da eski bir dilde kayitli kalsalar bile arayuz
 * dilinde gorunurler. Kullanici sablonlari oldugu gibi gosterilir.
 */
export class BetikModal {
  private readonly shell: ModalShell;
  private view: ModalView = 'list';
  private snippets: BitigSnippet[] = [];
  private filtered: BitigSnippet[] = [];
  private selected: BitigSnippet | null = null;
  private formValues: Record<string, string> = {};
  private activeCategory: BitigSnippet['category'] | 'All' = 'All';
  private query = '';

  constructor(rootEl: HTMLElement, private readonly tabStore: TabStore) {
    this.shell = new ModalShell(rootEl, {
      className: 'betik-modal',
      size: 'lg',
      title: t('betik.title'),
      subtitle: t('betik.subtitle'),
      icon: 'book',
      hints: []
    });

    const newBtn = button(t('betik.new'), 'secondary', 'plus', 'sm');
    newBtn.addEventListener('click', () => this.switchView('editor'));
    this.shell.headerActions?.prepend(newBtn);

    // Alt gorunumlerde Esc once listeye doner; listede modal kapanir.
    this.shell.body.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.view !== 'list') {
        e.preventDefault();
        this.switchView('list');
      }
    });
  }

  toggle(): void {
    if (this.shell.isOpen) this.shell.close();
    else void this.open();
  }

  async open(): Promise<void> {
    this.snippets = await window.bitig.snippets.list();
    this.activeCategory = 'All';
    this.query = '';
    this.shell.open();
    this.switchView('list');
  }

  /** Komut paletinden (#) dogrudan bir sablonun formunu acar. */
  async openSnippet(snippet: BitigSnippet): Promise<void> {
    this.snippets = await window.bitig.snippets.list();
    this.shell.open();
    this.openForm(snippet);
  }

  close(): void {
    this.shell.close();
  }

  private switchView(view: ModalView): void {
    this.view = view;
    this.shell.body.replaceChildren();
    if (view === 'list') this.renderListView();
    else if (view === 'form' && this.selected) this.renderFormView(this.selected);
    else if (view === 'editor') this.renderEditorView();
  }

  // ---------------------------------------------------------------------
  // Yerellestirme yardimcilari
  // ---------------------------------------------------------------------

  private label(snippet: BitigSnippet, field: 'name' | 'desc'): string {
    const fallback = field === 'name' ? snippet.name : snippet.description;
    if (!BUILTIN_IDS.has(snippet.id)) return fallback;
    const key = `snippet.${snippet.id}.${field}` as MessageKey;
    return key in en ? t(key) : fallback;
  }

  private variableLabel(snippet: BitigSnippet, variable: SnippetVariable): string {
    const key = `snippet.${snippet.id}.var.${variable.name}` as MessageKey;
    if (BUILTIN_IDS.has(snippet.id) && key in en) return t(key);
    return variable.label || variable.name;
  }

  private categoryLabel(category: string): string {
    const key = `betik.cat.${category}` as MessageKey;
    return key in en ? t(key) : category;
  }

  // ---------------------------------------------------------------------
  // 1. Liste
  // ---------------------------------------------------------------------

  private renderListView(): void {
    this.shell.setTitle(t('betik.title'), 'book');
    this.shell.setSubtitle(t('betik.subtitle'));
    this.shell.setHints([
      [['Enter'], t('betik.hint.open')],
      [['Esc'], t('common.close')]
    ]);

    const filterBar = document.createElement('div');
    filterBar.className = 'betik-filter-bar';
    const search = searchField(t('betik.searchPlaceholder'));
    search.input.value = this.query;

    const pills = document.createElement('div');
    pills.className = 'betik-cat-pills';
    pills.setAttribute('role', 'tablist');
    const present = new Set(this.snippets.map((s) => s.category));
    for (const cat of ['All' as const, ...CATEGORIES.filter((c) => present.has(c))]) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `betik-pill${this.activeCategory === cat ? ' active' : ''}`;
      pill.setAttribute('role', 'tab');
      pill.textContent = this.categoryLabel(cat);
      pill.addEventListener('click', () => {
        this.activeCategory = cat;
        pills.querySelectorAll('.betik-pill').forEach((p) => p.classList.toggle('active', p === pill));
        this.renderGrid(grid);
      });
      pills.appendChild(pill);
    }
    filterBar.append(search.wrap, pills);

    const grid = document.createElement('div');
    grid.className = 'betik-grid';
    this.renderGrid(grid);

    search.input.addEventListener('input', () => {
      this.query = search.input.value;
      this.renderGrid(grid);
    });
    search.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && this.filtered[0]) {
        e.preventDefault();
        this.openForm(this.filtered[0]);
      }
    });

    this.shell.body.append(filterBar, grid);
    search.input.focus();
  }

  private applyFilter(): void {
    const list =
      this.activeCategory === 'All' ? this.snippets : this.snippets.filter((s) => s.category === this.activeCategory);
    const query = this.query.trim();
    if (!query) {
      this.filtered = list;
      return;
    }
    this.filtered = list
      .map((s) => ({
        s,
        res: fuzzyScore(
          query,
          `${this.label(s, 'name')} ${this.label(s, 'desc')} ${s.template} ${(s.tags || []).join(' ')}`
        )
      }))
      .filter(({ res }) => res.matches)
      .sort((a, b) => b.res.score - a.res.score)
      .map(({ s }) => s);
  }

  private renderGrid(grid: HTMLElement): void {
    this.applyFilter();
    grid.replaceChildren();

    if (this.filtered.length === 0) {
      const empty = emptyState(t('betik.empty'), t('betik.emptyDesc'));
      empty.style.gridColumn = '1 / -1';
      grid.appendChild(empty);
      return;
    }

    for (const snippet of this.filtered) {
      const card = document.createElement('div');
      card.className = 'bx-card betik-card';
      card.tabIndex = 0;

      const header = document.createElement('div');
      header.className = 'betik-card-header';
      const title = document.createElement('h3');
      title.className = 'betik-card-title';
      title.textContent = this.label(snippet, 'name');
      const cat = document.createElement('span');
      cat.className = 'bx-badge';
      cat.textContent = this.categoryLabel(snippet.category);
      header.append(title, cat);

      const desc = document.createElement('p');
      desc.className = 'betik-card-desc';
      desc.textContent = this.label(snippet, 'desc');

      const code = document.createElement('div');
      code.className = 'bx-code';
      code.appendChild(renderTemplate(snippet.template));

      card.append(header, desc, code);
      card.addEventListener('click', () => this.openForm(snippet));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.openForm(snippet);
        }
      });
      grid.appendChild(card);
    }
  }

  private openForm(snippet: BitigSnippet): void {
    this.selected = snippet;
    this.formValues = {};
    for (const v of extractVariables(snippet)) this.formValues[v.name] = v.defaultValue || '';
    this.switchView('form');
  }

  // ---------------------------------------------------------------------
  // 2. Parametre formu + canli onizleme
  // ---------------------------------------------------------------------

  private renderFormView(snippet: BitigSnippet): void {
    this.shell.setTitle(this.label(snippet, 'name'), 'book');
    this.shell.setSubtitle(this.label(snippet, 'desc'));
    this.shell.setHints([
      [['Enter'], t('betik.run')],
      [['Esc'], t('betik.hint.back')]
    ]);

    const variables = extractVariables(snippet);
    const preview = document.createElement('div');
    preview.className = 'bx-code';
    const updatePreview = (): void => {
      preview.replaceChildren(renderTemplate(composeCommand(snippet.template, this.formValues)));
    };

    let firstInput: HTMLInputElement | null = null;
    if (variables.length > 0) {
      const fields = document.createElement('div');
      fields.className = 'betik-fields-grid';
      for (const v of variables) {
        const group = document.createElement('label');
        const label = document.createElement('span');
        label.className = 'bx-label';
        label.textContent = this.variableLabel(snippet, v);
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'bx-input is-mono';
        input.value = this.formValues[v.name] || '';
        input.placeholder = v.defaultValue || v.name;
        input.spellcheck = false;
        input.addEventListener('input', () => {
          this.formValues[v.name] = input.value;
          updatePreview();
        });
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            this.execute(snippet);
          }
        });
        firstInput ??= input;
        group.append(label, input);
        fields.appendChild(group);
      }
      this.shell.body.appendChild(fields);
    } else {
      const note = document.createElement('p');
      note.className = 'betik-note';
      note.textContent = t('betik.noParams');
      this.shell.body.appendChild(note);
    }

    const previewWrap = document.createElement('div');
    const previewLabel = document.createElement('span');
    previewLabel.className = 'bx-label';
    previewLabel.textContent = t('betik.preview');
    previewWrap.append(previewLabel, preview);
    updatePreview();

    const actions = document.createElement('div');
    actions.className = 'confirm-actions';
    actions.style.padding = '0';
    const backBtn = button(t('common.back'), 'ghost', 'arrowLeft');
    backBtn.addEventListener('click', () => this.switchView('list'));
    const copyBtn = button(t('betik.copy'), 'secondary', 'copy');
    copyBtn.addEventListener('click', () => {
      void navigator.clipboard.writeText(composeCommand(snippet.template, this.formValues));
      setButtonContent(copyBtn, t('common.copied'), 'check');
      setTimeout(() => setButtonContent(copyBtn, t('betik.copy'), 'copy'), 1500);
    });
    const runBtn = button(t('betik.run'), 'primary', 'play');
    runBtn.addEventListener('click', () => this.execute(snippet));
    actions.append(backBtn, copyBtn, runBtn);
    backBtn.style.marginRight = 'auto';

    this.shell.body.append(previewWrap, actions);
    (firstInput ?? runBtn).focus();
  }

  private execute(snippet: BitigSnippet): void {
    const finalCmd = composeCommand(snippet.template, this.formValues);
    this.close();
    this.tabStore.writeToActivePane(`${finalCmd}\r`);
  }

  // ---------------------------------------------------------------------
  // 3. Yeni sablon editoru
  // ---------------------------------------------------------------------

  private renderEditorView(): void {
    this.shell.setTitle(t('betik.editorTitle'), 'pencil');
    this.shell.setSubtitle(t('betik.subtitle'));
    this.shell.setHints([[['Esc'], t('betik.hint.back')]]);

    const form = document.createElement('div');
    form.className = 'betik-editor-form';

    const nameInput = textInput(t('betik.field.namePlaceholder'));
    const descInput = textInput(t('betik.field.descPlaceholder'));
    const catSelect = document.createElement('select');
    catSelect.className = 'bx-input';
    for (const cat of CATEGORIES) {
      const opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = this.categoryLabel(cat);
      catSelect.appendChild(opt);
    }
    catSelect.value = 'General';
    const tplArea = document.createElement('textarea');
    tplArea.className = 'bx-input';
    tplArea.placeholder = t('betik.field.templatePlaceholder');
    tplArea.rows = 4;
    tplArea.spellcheck = false;

    const row = document.createElement('div');
    row.className = 'betik-editor-row';
    row.append(field(t('betik.field.name'), nameInput), field(t('betik.field.category'), catSelect));

    const error = document.createElement('p');
    error.className = 'bilge-error hidden';

    const actions = document.createElement('div');
    actions.className = 'confirm-actions';
    actions.style.padding = '0';
    const backBtn = button(t('common.back'), 'ghost', 'arrowLeft');
    backBtn.style.marginRight = 'auto';
    backBtn.addEventListener('click', () => this.switchView('list'));
    const saveBtn = button(t('betik.saveTemplate'), 'primary', 'check');
    actions.append(backBtn, saveBtn);

    saveBtn.addEventListener('click', async () => {
      const name = nameInput.value.trim();
      const template = tplArea.value.trim();
      nameInput.classList.toggle('is-invalid', !name);
      tplArea.classList.toggle('is-invalid', !template);
      if (!name || !template) {
        error.textContent = t('betik.validation');
        error.classList.remove('hidden');
        return;
      }
      const snippet: BitigSnippet = {
        id: `custom-${crypto.randomUUID().slice(0, 8)}`,
        name,
        description: descInput.value.trim(),
        template,
        category: catSelect.value as BitigSnippet['category']
      };
      this.snippets = await window.bitig.snippets.save(snippet);
      this.switchView('list');
    });

    form.append(row, field(t('betik.field.desc'), descInput), field(t('betik.field.template'), tplArea), error, actions);
    this.shell.body.appendChild(form);
    nameInput.focus();
  }
}

function extractVariables(snippet: BitigSnippet): SnippetVariable[] {
  const names: string[] = [];
  for (const match of snippet.template.matchAll(VARIABLE_PATTERN)) {
    if (!names.includes(match[1])) names.push(match[1]);
  }
  const defined = snippet.variables || [];
  return names.map((name) => defined.find((v) => v.name === name) ?? { name, label: name, defaultValue: '' });
}

function composeCommand(template: string, values: Record<string, string>): string {
  return template.replace(VARIABLE_PATTERN, (_m, name: string) => {
    const value = values[name];
    return value !== undefined && value !== '' ? value : `{{${name}}}`;
  });
}

/** Sablonu, doldurulmamis {{degisken}}leri vurgulayarak cizer. */
function renderTemplate(text: string): DocumentFragment {
  const frag = document.createDocumentFragment();
  let last = 0;
  for (const match of text.matchAll(VARIABLE_PATTERN)) {
    const index = match.index ?? 0;
    frag.append(text.slice(last, index));
    const tok = document.createElement('span');
    tok.className = 'tok-var';
    tok.textContent = match[0];
    frag.appendChild(tok);
    last = index + match[0].length;
  }
  frag.append(text.slice(last));
  return frag;
}

function textInput(placeholder: string): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'bx-input';
  input.placeholder = placeholder;
  input.addEventListener('input', () => input.classList.remove('is-invalid'));
  return input;
}

function field(labelText: string, control: HTMLElement): HTMLLabelElement {
  const wrap = document.createElement('label');
  const label = document.createElement('span');
  label.className = 'bx-label';
  label.textContent = labelText;
  wrap.append(label, control);
  return wrap;
}

