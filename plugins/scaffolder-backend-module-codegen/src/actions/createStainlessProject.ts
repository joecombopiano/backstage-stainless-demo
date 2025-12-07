import { CatalogClient } from '@backstage/catalog-client';
import { createTemplateAction } from '@backstage/plugin-scaffolder-node';
// packages/backend/src/plugins/scaffolder/actions/openapiGenerate.ts
import fetch from 'node-fetch';


export function createStainlessProjectAction(options: { catalogClient: CatalogClient }) {
    // For more information on how to define custom actions, see
    //   https://backstage.io/docs/features/software-templates/writing-custom-actions

    return createTemplateAction({
        id: 'stainless:create-project',
        description: 'Runs an example action',
        schema: {
            input: {
                apiRef: z =>
                    z.string({
                        description:
                            "Api reference to generate from",
                    }),
                projectName: z =>
                    z.string({
                        description:
                            "Project name",
                    }),
                token: z =>
                    z.string({
                        description:
                            "Stainless token",
                    }),
            },
        },
        async handler(ctx) {
            const { apiRef, projectName, token } = ctx.input;

            // 1. Load entity from catalog
            const entity = await options.catalogClient.getEntityByRef(apiRef, {
                token: ctx.secrets?.backstageToken,
            });

            if (!entity) {
                throw new Error(`API entity ${apiRef} not found`);
            }

            const definition = (entity as any).spec?.definition as string;
            if (!definition) {
                throw new Error(`API entity ${apiRef} has no spec.definition`);
            }
            
            const base64 = Buffer.from(definition, 'utf8').toString('base64');
            const openApiSpec = `data:application/x-yaml;base64,${base64}`;

            const response = await fetch('https://app.stainless.com/api/orgs/acme-joecombopiano/projects', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Cookie': `__Secure-session=${token}`
                },
                body: JSON.stringify({
                    orgName: 'acme-joecombopiano',
                    useExampleSpec: false,
                    languages: ['typescript','java','python'],
                    displayName: projectName,
                    projectName: projectName,
                    openApiSpec: openApiSpec,
                }),
            });
            if (!response.ok) {
                throw new Error(`Failed to create Stainless project: ${response.statusText}`);
            }

            ctx.logger.info('Stainless project created');
        },
    });
}
