// The tet-lacquer theme. `astryx experimental theme editor` wrote this file once and never changes it again.
// The checked settings live in tet-lacquer.settings.json and the generated tet-lacquer.settings.ts;
// change them with `astryx experimental theme editor set tet-lacquer ...`. Add your own changes below: they win over the settings.
import {defineTheme} from '@astryxdesign/core/theme';
import {tetLacquerSettings} from './tet-lacquer.settings';

export const tetLacquerTheme = defineTheme({
  extends: tetLacquerSettings,
  name: 'tet-lacquer',
});
