import { createBackendModule } from "@backstage/backend-plugin-api";
import { coreServices } from "@backstage/backend-plugin-api";
import { scaffolderActionsExtensionPoint } from '@backstage/plugin-scaffolder-node';
import { CatalogClient } from '@backstage/catalog-client';

import { generateServiceAction } from "./actions/generateCode";
import { createStainlessProjectAction } from "./actions/createStainlessProject";
/**
 * A backend module that registers the action into the scaffolder
 */
export const scaffolderModule = createBackendModule({
  moduleId: 'example-action',
  pluginId: 'scaffolder',
  register({ registerInit }) {
    registerInit({
      deps: {
        scaffolderActions: scaffolderActionsExtensionPoint,
        discovery: coreServices.discovery,
      },
      async init({ scaffolderActions, discovery }) {
        const catalogClient = new CatalogClient({ discoveryApi: discovery });
        scaffolderActions.addActions(generateServiceAction({ catalogClient }));
        scaffolderActions.addActions(createStainlessProjectAction({catalogClient}));
      }
    });
  },
})
