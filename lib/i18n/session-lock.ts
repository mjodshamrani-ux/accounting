/** Saving a session with a password, and opening one. */
export const sessionLockCopy = {
  ar: {
    save: 'شفّر الجلسة واحفظها',
    saveTitle: 'احفظ الجلسة بكلمة مرور',
    saveIntro:
      'يتضمن ملف الجلسة ملفاتك وقراراتك. بكلمة المرور لا يقرؤه أحد غيرك، حتى على جهاز مشترك.',
    forgotten:
      'لا نحفظ كلمة المرور ولا نستطيع استعادتها. إذا نسيتها فلن يُفتح هذا الملف. وعلى جهاز مشترك لا تقبل أن يحفظها المتصفح.',
    password: 'كلمة المرور',
    again: 'أعد كتابة كلمة المرور',
    show: 'أظهر كلمة المرور',
    short: (n: number) => `اكتب ${n} أحرف أو أكثر.`,
    differ: 'كلمتا المرور مختلفتان.',
    lock: 'شفّر الملف ونزّله',
    cancel: 'ألغِ الأمر',
    openTitle: 'هذه الجلسة مشفّرة',
    openIntro: 'اكتب كلمة المرور التي حُفظت بها. لا تُرسل ولا تُحفظ.',
    open: 'افتح الجلسة',
    closed: 'لم تُفتح الجلسة. كلمة المرور غير صحيحة، أو تغيّر الملف بعد حفظه.',
    damaged: 'ملف الجلسة المشفّر تالف أو ناقص. استخدم نسخة أخرى منه.',
    working: 'جارٍ التحقق…',
    unsaved: (n: number) => `قرارات لم تُحفظ في ملف الجلسة: ${n}.`,
    unsavedNote:
      'لا يحفظ تراصف شيئًا تلقائيًا على هذا الجهاز. إذا أغلقت الصفحة قبل حفظها فستضيع.',
    toSave: 'اذهب إلى الحفظ',
  },
  en: {
    save: 'Encrypt and save the session',
    saveTitle: 'Save the session with a password',
    saveIntro:
      'The session file contains your files and decisions. With a password nobody else can read it, even on a shared device.',
    forgotten:
      'We do not keep the password and cannot recover it. If you forget it, this file will not open. On a shared device, do not let the browser save it.',
    password: 'Password',
    again: 'Type the password again',
    show: 'Show the password',
    short: (n: number) => `Type ${n} characters or more.`,
    differ: 'The two passwords are different.',
    lock: 'Encrypt and download',
    cancel: 'Cancel',
    openTitle: 'This session is encrypted',
    openIntro:
      'Type the password it was saved with. It is not sent and not kept.',
    open: 'Open the session',
    closed:
      'The session did not open. The password is wrong, or the file changed after it was saved.',
    damaged:
      'The encrypted session file is damaged or incomplete. Use another copy of it.',
    working: 'Checking…',
    unsaved: (n: number) => `Decisions not saved to a session file: ${n}.`,
    unsavedNote:
      'Tarasuf saves nothing on this device by itself. If you close the page before saving them, they are lost.',
    toSave: 'Go to saving',
  },
} as const;
