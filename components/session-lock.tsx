import {
  useId,
  useState,
  useSyncExternalStore,
  type SyntheticEvent,
} from 'react';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n/context';
import { sessionLockCopy } from '@/lib/i18n/session-lock';
import {
  isLockedSession,
  lockedSize,
  longEnough,
  PASSWORD_LENGTH,
  SessionLockError,
  unlockSession,
} from '@/lib/session-lock';

function Password({
  label,
  value,
  onChange,
  describedBy,
  shown,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  describedBy: string;
  shown: boolean;
}) {
  const id = useId();
  return (
    <div className="stack">
      <label htmlFor={id}>{label}</label>
      <Input
        id={id}
        type={shown ? 'text' : 'password'}
        dir="auto"
        // The browser is not asked to keep it: the device may be shared.
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-describedby={describedBy}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function Show({
  shown,
  onShow,
}: {
  shown: boolean;
  onShow: (shown: boolean) => void;
}) {
  const { lang } = useI18n();
  return (
    <label className="checkline">
      <input
        type="checkbox"
        checked={shown}
        onChange={(event) => onShow(event.target.checked)}
      />
      {sessionLockCopy[lang].show}
    </label>
  );
}

/** The two ways a session is saved: with a password, offered first, or as it
 * always was. */
export function SessionSave({
  label,
  disabled,
  onSave,
}: {
  label: string;
  disabled: boolean;
  onSave: (password?: string) => void;
}) {
  return (
    <>
      <SaveLocked disabled={disabled} onPassword={onSave} />
      <Button variant="outline" disabled={disabled} onClick={() => onSave()}>
        {label}
      </Button>
    </>
  );
}

/** Saves the session with a password. The words typed live in this dialog only,
 * and leave it when it closes. */
function SaveLocked({
  disabled,
  onPassword,
}: {
  disabled: boolean;
  onPassword: (password: string) => void;
}) {
  const { lang, dir } = useI18n();
  const copy = sessionLockCopy[lang];
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [shown, setShown] = useState(false);
  const [problem, setProblem] = useState('');
  const line = useId();
  const show = (next: boolean) => {
    setPassword('');
    setAgain('');
    setShown(false);
    setProblem('');
    setOpen(next);
  };
  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (!longEnough(password)) return setProblem(copy.short(PASSWORD_LENGTH));
    if (password !== again) return setProblem(copy.differ);
    show(false);
    onPassword(password);
  };
  return (
    <>
      <Button disabled={disabled} onClick={() => show(true)} data-save-locked>
        {copy.save}
      </Button>
      <AlertDialog open={open} onOpenChange={show}>
        <AlertDialogContent dir={dir} data-session-lock="save">
          <form className="stack" autoComplete="off" onSubmit={submit}>
            <AlertDialogTitle>{copy.saveTitle}</AlertDialogTitle>
            <AlertDialogDescription>{copy.saveIntro}</AlertDialogDescription>
            <p>
              <strong>{copy.forgotten}</strong>
            </p>
            <Password
              label={copy.password}
              value={password}
              onChange={setPassword}
              describedBy={line}
              shown={shown}
            />
            <Password
              label={copy.again}
              value={again}
              onChange={setAgain}
              describedBy={line}
              shown={shown}
            />
            <Show shown={shown} onShow={setShown} />
            <p id={line} role="alert" data-lock-problem>
              {problem}
            </p>
            <AlertDialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => show(false)}
              >
                {copy.cancel}
              </Button>
              <Button type="submit">{copy.lock}</Button>
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

type Request = {
  file: ArrayBuffer;
  settle: (opened: ArrayBuffer | null) => void;
};
let request: Request | null = null;
const listeners = new Set<() => void>();
const place = (next: Request | null) => {
  request?.settle(null);
  request = next;
  for (const listener of listeners) listener();
};

/** The session inside a chosen file. One saved with a password is opened only
 * with it; nothing is returned if the accountant gives up. */
export async function readSessionFile(file: Blob): Promise<ArrayBuffer | null> {
  const bytes = await file.arrayBuffer();
  if (!isLockedSession(bytes)) return bytes;
  return new Promise((settle) => place({ file: bytes, settle }));
}

/** The same, inside an operation: a session beyond the workspace's limit is
 * refused with its own word, and giving up ends the operation quietly. */
export async function openedSession(
  file: Blob,
  limit: number,
  tooLarge: string,
): Promise<ArrayBuffer> {
  if (file.size > lockedSize(limit)) throw Error(tooLarge);
  const session = await readSessionFile(file);
  if (!session) throw new SessionLockError('given-up');
  if (session.byteLength > limit) throw Error(tooLarge);
  return session;
}

/** Placed once in the page: asks for the password of a locked session. */
export function UnlockSession() {
  const { lang, dir } = useI18n();
  const copy = sessionLockCopy[lang];
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => request,
    () => null,
  );
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState('');
  const [working, setWorking] = useState(false);
  const [shown, setShown] = useState(false);
  const line = useId();
  const clear = () => {
    setPassword('');
    setShown(false);
    setProblem('');
  };
  const submit = async (event: SyntheticEvent) => {
    event.preventDefault();
    if (!current || working) return;
    setWorking(true);
    setProblem('');
    try {
      const opened = await unlockSession(current.file, password);
      if (request !== current) return;
      clear();
      current.settle(opened);
      place(null);
    } catch (error) {
      setProblem(
        error instanceof SessionLockError && error.reason === 'closed'
          ? copy.closed
          : copy.damaged,
      );
    } finally {
      setWorking(false);
    }
  };
  return (
    <AlertDialog
      open={!!current}
      onOpenChange={(open) => {
        if (open) return;
        clear();
        place(null);
      }}
    >
      <AlertDialogContent dir={dir} data-session-lock="open">
        <form
          className="stack"
          autoComplete="off"
          onSubmit={(event) => void submit(event)}
        >
          <AlertDialogTitle>{copy.openTitle}</AlertDialogTitle>
          <AlertDialogDescription>{copy.openIntro}</AlertDialogDescription>
          <Password
            label={copy.password}
            value={password}
            onChange={setPassword}
            describedBy={line}
            shown={shown}
          />
          <Show shown={shown} onShow={setShown} />
          <p id={line} role="alert" data-lock-problem>
            {working ? copy.working : problem}
          </p>
          <AlertDialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                clear();
                place(null);
              }}
            >
              {copy.cancel}
            </Button>
            <Button type="submit" disabled={working || !password}>
              {copy.open}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
