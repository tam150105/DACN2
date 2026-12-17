// The winter-frost theme. `astryx experimental theme editor` wrote this file once and never changes it again.
// The checked settings live in winter-frost.settings.json and the generated winter-frost.settings.ts;
// change them with `astryx experimental theme editor set winter-frost ...`. Add your own changes below: they win over the settings.
import {defineTheme} from '@astryxdesign/core/theme';
import {winterFrostSettings} from './winter-frost.settings';

export const winterFrostTheme = defineTheme({
  extends: winterFrostSettings,
  name: 'winter-frost',
});
