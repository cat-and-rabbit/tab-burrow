import { setupScheduledCleanupListeners } from '../chrome/alarms';
import { setupExtensionActionClick } from '../chrome/actionCleanup';

setupScheduledCleanupListeners();
setupExtensionActionClick();
