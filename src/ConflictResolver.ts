import * as vscode from 'vscode';

export type ConflictResolution = 'overwrite-local' | 'overwrite-cloud' | 'cancel';

export async function checkConflict(
  localTimestamp: number,
  cloudTimestamp: number,
): Promise<ConflictResolution> {
  // Cloud is newer or equal — safe to restore without prompting
  if (cloudTimestamp >= localTimestamp) {
    return 'overwrite-local';
  }

  // Local is newer — ask the user
  const choice = await vscode.window.showWarningMessage(
    'Antigravity Sync: Your local settings are newer than the cloud backup. What would you like to do?',
    { modal: true },
    'Overwrite Local (Use Cloud)',
    'Overwrite Cloud (Upload Local)',
  );

  if (choice === 'Overwrite Local (Use Cloud)') {
    return 'overwrite-local';
  }
  if (choice === 'Overwrite Cloud (Upload Local)') {
    return 'overwrite-cloud';
  }
  return 'cancel';
}
