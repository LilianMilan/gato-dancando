import { spawn, type ChildProcess } from 'child_process';
import * as vscode from 'vscode';

const SECTION = 'gatoDancando';

/** Altura (px) em que media/gato-dancando.webp foi gerado. */
const CAT_IMAGE_HEIGHT = 360;
const CAT_IMAGE_WIDTH = 282;

/** Estimativas de layout do VS Code (px) para achar o centro do editor. */
const ACTIVITY_BAR_PX = 48;
const GUTTER_AND_MINIMAP_PX = 170;

type PlacementMode = 'belowText' | 'screenBottom';

interface Settings {
  enabled: boolean;
  sound: boolean;
  size: number;
  duration: number;
  cooldown: number;
  buildPatterns: string[];
  listenTerminal: boolean;
  listenTasks: boolean;
  listenDebug: boolean;
}

function getSettings(): Settings {
  const c = vscode.workspace.getConfiguration(SECTION);
  return {
    enabled: c.get<boolean>('enabled', true),
    sound: c.get<boolean>('sound', true),
    size: Math.min(600, Math.max(80, c.get<number>('size', 300))),
    duration: Math.max(500, c.get<number>('duration', 4000)),
    cooldown: Math.max(0, c.get<number>('cooldown', 10000)),
    buildPatterns: c.get<string[]>('buildPatterns', []),
    listenTerminal: c.get<boolean>('listenTerminal', true),
    listenTasks: c.get<boolean>('listenTasks', true),
    listenDebug: c.get<boolean>('listenDebug', true),
  };
}

/** Compila os padrões de build, ignorando (e avisando uma vez) os inválidos. */
class PatternMatcher {
  private key = '';
  private regexes: RegExp[] = [];
  private warned = new Set<string>();

  matches(text: string, patterns: string[]): boolean {
    const key = patterns.join('\u0000');
    if (key !== this.key) {
      this.key = key;
      this.regexes = [];
      for (const p of patterns) {
        try {
          this.regexes.push(new RegExp(p, 'i'));
        } catch {
          if (!this.warned.has(p)) {
            this.warned.add(p);
            vscode.window.showWarningMessage(`Gato Dançando: padrão inválido ignorado: ${p}`);
          }
        }
      }
    }
    return this.regexes.some((r) => r.test(text));
  }
}

/**
 * Toca um WAV com o player nativo do sistema (decorações e webviews escondidos
 * não tocam áudio). Se o player não existir, fica em silêncio.
 */
class SoundPlayer implements vscode.Disposable {
  private proc: ChildProcess | undefined;

  constructor(private readonly file: string) {}

  play(): void {
    this.stop();
    const [cmd, ...args] = soundCommand(this.file);
    try {
      const p = spawn(cmd, args, { stdio: 'ignore', windowsHide: true });
      p.on('error', () => undefined);
      p.on('exit', () => {
        if (this.proc === p) {
          this.proc = undefined;
        }
      });
      this.proc = p;
    } catch {
      // Sem player de áudio: o gato dança em silêncio.
    }
  }

  stop(): void {
    this.proc?.kill();
    this.proc = undefined;
  }

  dispose(): void {
    this.stop();
  }
}

function soundCommand(file: string): string[] {
  switch (process.platform) {
    case 'win32':
      return [
        'powershell.exe',
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `(New-Object System.Media.SoundPlayer '${file.replace(/'/g, "''")}').PlaySync()`,
      ];
    case 'darwin':
      return ['afplay', file];
    default:
      return ['sh', '-c', 'paplay "$0" 2>/dev/null || aplay -q "$0"', file];
  }
}

/**
 * Mostra o gato por cima do editor, embaixo e no centro.
 *
 * Usa uma decoração de texto cujo ::before recebe o WebP animado e é
 * posicionado em absoluto (truque de CSS via `textDecoration`). Se não houver
 * nenhum editor de texto aberto, cai para um painel webview ao lado.
 */
class CatDancer implements vscode.Disposable {
  private decoration: vscode.TextEditorDecorationType | undefined;
  private mode: PlacementMode | undefined;
  private editor: vscode.TextEditor | undefined;
  private panel: vscode.WebviewPanel | undefined;
  private closeTimer: ReturnType<typeof setTimeout> | undefined;
  private lastShown = 0;
  private readonly scrollListener: vscode.Disposable;
  private readonly sound: SoundPlayer;

  constructor(private readonly extensionUri: vscode.Uri) {
    this.sound = new SoundPlayer(vscode.Uri.joinPath(extensionUri, 'media', 'gato-dancando.wav').fsPath);
    // Mantém o gato no topo da área visível se o usuário rolar o arquivo.
    this.scrollListener = vscode.window.onDidChangeTextEditorVisibleRanges((e) => {
      if (this.decoration && e.textEditor === this.editor) {
        this.place();
      }
    });
  }

  /** Faz o gato dançar. `force` ignora o cooldown (usado pelo comando manual). */
  dance(force = false): void {
    const s = getSettings();

    if (this.decoration || this.panel) {
      // Já está dançando: só reinicia o timer.
      this.scheduleHide(s.duration);
      return;
    }

    const now = Date.now();
    if (!force && now - this.lastShown < s.cooldown) {
      return;
    }
    this.lastShown = now;

    const editor = vscode.window.activeTextEditor ?? vscode.window.visibleTextEditors[0];
    if (editor) {
      this.showInEditor(editor);
    } else {
      this.showInPanel();
    }
    if (s.sound) {
      this.sound.play();
    }
    this.scheduleHide(s.duration);
  }

  private showInEditor(editor: vscode.TextEditor): void {
    this.editor = editor;
    this.place();
  }

  /**
   * Coloca o gato embaixo, centralizado:
   * - se o fim do arquivo está visível, logo abaixo da última linha (no espaço em branco);
   * - senão, encostado no rodapé da área visível, por cima do código.
   */
  private place(): void {
    const editor = this.editor;
    if (!editor) {
      return;
    }
    const lastVisible = editor.visibleRanges.at(-1)?.end.line ?? 0;
    const lastLine = editor.document.lineCount - 1;
    const mode: PlacementMode = lastVisible >= lastLine ? 'belowText' : 'screenBottom';

    if (!this.decoration || this.mode !== mode) {
      this.decoration?.dispose();
      this.decoration = this.createDecoration(mode);
      this.mode = mode;
    }
    const pos = new vscode.Position(Math.min(lastVisible, lastLine), 0);
    editor.setDecorations(this.decoration, [new vscode.Range(pos, pos)]);
  }

  private createDecoration(mode: PlacementMode): vscode.TextEditorDecorationType {
    const scale = getSettings().size / CAT_IMAGE_HEIGHT;
    const vertical =
      mode === 'belowText'
        ? ['top: calc(100% + 8px)', 'transform-origin: top center']
        : ['bottom: 4px', 'transform-origin: bottom center'];

    // O CSS só enxerga a coluna 0 do texto, não a largura do editor (a API não
    // informa pixels). Estimamos o centro da área de texto a partir da largura da
    // janela: tira a barra de atividades, divide pelos editores lado a lado e
    // desconta números de linha + minimapa. A barra lateral aberta desloca o gato
    // um pouco para a direita, mas ele continua inteiro na tela.
    const columns = new Set(
      vscode.window.visibleTextEditors.map((e) => e.viewColumn ?? vscode.ViewColumn.One),
    ).size || 1;
    const centerFromText = `((100vw - ${ACTIVITY_BAR_PX}px) / ${columns} - ${GUTTER_AND_MINIMAP_PX}px) / 2`;
    const left = `max(0px, calc(${centerFromText} - ${CAT_IMAGE_WIDTH / 2}px))`;

    return vscode.window.createTextEditorDecorationType({
      before: {
        contentIconPath: vscode.Uri.joinPath(this.extensionUri, 'media', 'gato-dancando.webp'),
        // Injeta CSS: tira o gato do fluxo do texto, centraliza e ajusta o tamanho.
        textDecoration: [
          'none',
          'position: absolute',
          `left: ${left}`,
          ...vertical,
          `transform: scale(${scale.toFixed(3)})`,
          'z-index: 1000',
          'pointer-events: none',
        ].join('; '),
      },
      rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
    });
  }

  private showInPanel(): void {
    const mediaRoot = vscode.Uri.joinPath(this.extensionUri, 'media');
    const panel = vscode.window.createWebviewPanel(
      'gatoDancando.dance',
      '🐈 Gato Dançando',
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      { enableScripts: false, localResourceRoots: [mediaRoot] },
    );
    panel.iconPath = vscode.Uri.joinPath(mediaRoot, 'icon.png');
    const img = panel.webview.asWebviewUri(vscode.Uri.joinPath(mediaRoot, 'gato-dancando.webp'));
    const csp = `default-src 'none'; img-src ${panel.webview.cspSource}; style-src 'unsafe-inline'`;
    panel.webview.html = /* html */ `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <style>
    html, body { height: 100%; margin: 0; background: transparent; overflow: hidden; }
    body { display: flex; align-items: center; justify-content: center; }
    img { max-width: 90%; max-height: 90%; object-fit: contain; }
  </style>
</head>
<body><img src="${img}" alt="Gato dançando"></body>
</html>`;
    panel.onDidDispose(() => {
      if (this.panel === panel) {
        this.panel = undefined;
      }
    });
    this.panel = panel;
  }

  private scheduleHide(ms: number): void {
    this.clearTimer();
    this.closeTimer = setTimeout(() => this.hide(), ms);
  }

  private clearTimer(): void {
    if (this.closeTimer) {
      clearTimeout(this.closeTimer);
      this.closeTimer = undefined;
    }
  }

  private hide(): void {
    this.clearTimer();
    this.decoration?.dispose();
    this.decoration = undefined;
    this.mode = undefined;
    this.editor = undefined;
    this.panel?.dispose();
    this.panel = undefined;
    this.sound.stop();
  }

  dispose(): void {
    this.hide();
    this.scrollListener.dispose();
  }
}

class StatusItem implements vscode.Disposable {
  private readonly item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);

  constructor() {
    this.item.command = `${SECTION}.toggle`;
    this.refresh();
    this.item.show();
  }

  refresh(): void {
    const on = getSettings().enabled;
    this.item.text = on ? '🐈' : '🐈 off';
    this.item.tooltip = on
      ? 'Gato Dançando ligado: dança quando o build passa. Clique para desligar.'
      : 'Gato Dançando desligado. Clique para ligar.';
  }

  dispose(): void {
    this.item.dispose();
  }
}

function taskText(task: vscode.Task): string {
  const parts = [task.name, `${task.source}: ${task.name}`];
  if (task.detail) {
    parts.push(task.detail);
  }
  const exec = task.execution;
  if (exec instanceof vscode.ShellExecution) {
    const cmd = typeof exec.command === 'string' ? exec.command : exec.command?.value;
    const args = (exec.args ?? []).map((a) => (typeof a === 'string' ? a : a.value));
    parts.push(exec.commandLine ?? [cmd, ...args].filter(Boolean).join(' '));
  } else if (exec instanceof vscode.ProcessExecution) {
    parts.push([exec.process, ...exec.args].join(' '));
  }
  // Tasks de npm detectadas automaticamente: { type: 'npm', script: 'build' }
  const script = (task.definition as { script?: unknown }).script;
  if (typeof script === 'string') {
    parts.push(`${task.definition.type} run ${script}`);
  }
  return parts.join('\n');
}

export function activate(context: vscode.ExtensionContext): void {
  const dancer = new CatDancer(context.extensionUri);
  const status = new StatusItem();
  const matcher = new PatternMatcher();

  context.subscriptions.push(
    dancer,
    status,

    vscode.commands.registerCommand(`${SECTION}.dance`, () => dancer.dance(true)),

    vscode.commands.registerCommand(`${SECTION}.toggle`, async () => {
      const enabled = !getSettings().enabled;
      await vscode.workspace
        .getConfiguration(SECTION)
        .update('enabled', enabled, vscode.ConfigurationTarget.Global);
      vscode.window.showInformationMessage(
        enabled ? 'Gato Dançando ligado 🐈💃' : 'Gato Dançando desligado 🐈💤',
      );
    }),

    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration(`${SECTION}.enabled`)) {
        status.refresh();
      }
    }),

    // 1. Comandos digitados no terminal integrado (precisa de shell integration).
    vscode.window.onDidEndTerminalShellExecution((e) => {
      const s = getSettings();
      if (!s.enabled || !s.listenTerminal || e.exitCode !== 0) {
        return;
      }
      const cmd = e.execution.commandLine.value;
      if (cmd && matcher.matches(cmd, s.buildPatterns)) {
        dancer.dance();
      }
    }),

    // 2. Tasks do VS Code (Ctrl+Shift+B etc.).
    vscode.tasks.onDidEndTaskProcess((e) => {
      const s = getSettings();
      if (!s.enabled || !s.listenTasks || e.exitCode !== 0) {
        return;
      }
      const task = e.execution.task;
      const isBuildGroup = task.group?.id === vscode.TaskGroup.Build.id;
      if (isBuildGroup || matcher.matches(taskText(task), s.buildPatterns)) {
        dancer.dance();
      }
    }),

    // 3. Programas rodados com F5 / Run (o depurador avisa o código de saída).
    vscode.debug.registerDebugAdapterTrackerFactory('*', {
      createDebugAdapterTracker: () => ({
        onDidSendMessage: (m: { type?: string; event?: string; body?: { exitCode?: number } }) => {
          const s = getSettings();
          if (
            s.enabled &&
            s.listenDebug &&
            m?.type === 'event' &&
            m.event === 'exited' &&
            m.body?.exitCode === 0
          ) {
            dancer.dance();
          }
        },
      }),
    }),
  );
}

export function deactivate(): void {
  // Tudo é liberado via context.subscriptions.
}
