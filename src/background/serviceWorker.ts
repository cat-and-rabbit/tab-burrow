import { setupScheduledCleanupListeners } from '../chrome/alarms';
import {
  setupExtensionActionClick,
  setupExtensionActionPopup
} from '../chrome/actionCleanup';
import { setupStaleTabBadge } from '../chrome/badge';

setupScheduledCleanupListeners();
setupExtensionActionClick();
setupExtensionActionPopup();
setupStaleTabBadge();
