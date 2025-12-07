import { createTemplateAction } from '@backstage/plugin-scaffolder-node';
// packages/backend/src/plugins/scaffolder/actions/openapiGenerate.ts
import { CatalogClient } from '@backstage/catalog-client';
import fetch from 'node-fetch';
import fs from 'fs-extra';
import path from 'path';
import { execFile } from 'child_process';
import util from 'util';
import yaml from 'js-yaml';

const execFileAsync = util.promisify(execFile);

function looksLikeUrl(str: string) {
  return /^https?:\/\//.test(str);
}

interface OpenAPISpec {
  paths?: {
    [path: string]: {
      [method: string]: {
        operationId?: string;
        summary?: string;
        description?: string;
      };
    };
  };
  info?: {
    title?: string;
    version?: string;
  };
}

function generateExpressRoutes(spec: OpenAPISpec): string {
  const paths = spec.paths || {};
  const routes: string[] = [];
  
  // Find the main API class name (typically from the generated code)
  // For now, we'll use a generic approach
  routes.push('// Auto-generated routes from OpenAPI specification');
  routes.push('// TODO: Import your generated API client classes');
  routes.push('');
  
  // Group routes by path
  for (const [pathPattern, methods] of Object.entries(paths)) {
    for (const [method, operation] of Object.entries(methods)) {
      if (['get', 'post', 'put', 'patch', 'delete'].includes(method.toLowerCase())) {
        const operationId = operation.operationId || `${method}_${pathPattern.replace(/[^a-zA-Z0-9]/g, '_')}`;
        const expressMethod = method.toLowerCase();
        const routePath = pathPattern.replace(/\{([^}]+)\}/g, ':$1');
        
        routes.push(`// ${operation.summary || operation.description || operationId}`);
        routes.push(`app.${expressMethod}('${routePath}', async (req, res) => {`);
        routes.push(`  try {`);
        routes.push(`    // TODO: Implement handler for ${operationId}`);
        routes.push(`    // Example:`);
        routes.push(`    // const result = await apiClient.${operationId}(req.params, req.body);`);
        routes.push(`    // res.json(result);`);
        routes.push(`    res.json({ message: 'Not implemented: ${operationId}' });`);
        routes.push(`  } catch (error) {`);
        routes.push(`    res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });`);
        routes.push(`  }`);
        routes.push(`});`);
        routes.push('');
      }
    }
  }
  
  return routes.join('\n');
}

async function parseOpenAPISpec(specPath: string): Promise<OpenAPISpec> {
  const content = await fs.readFile(specPath, 'utf8');
  
  // Try to parse as YAML first, then JSON
  try {
    return yaml.load(content) as OpenAPISpec;
  } catch {
    return JSON.parse(content) as OpenAPISpec;
  }
}
/**
 * Creates an `acme:example` Scaffolder action.
 *
 * @remarks
 *
 * See {@link https://example.com} for more information.
 *
 * @public
 */
export function generateServiceAction(options: { catalogClient: CatalogClient }) {
  // For more information on how to define custom actions, see
  //   https://backstage.io/docs/features/software-templates/writing-custom-actions
  return createTemplateAction({
    id: 'generate:node',
    description: 'Runs an example action',
    schema: {
      input: {
        apiRef: z =>
          z.string({
            description:
              "Api reference to generate from",
          }),
      },
    },
    async handler(ctx) {
      const { apiRef } = ctx.input;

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

      // 2. Write OpenAPI spec into workspace
      const specPath = path.join(ctx.workspacePath, 'openapi.yaml');

      if (looksLikeUrl(definition)) {
        const res = await fetch(definition);
        if (!res.ok) {
          throw new Error(`Failed to download OpenAPI spec from ${definition}: ${res.statusText}`);
        }
        const body = await res.text();
        await fs.writeFile(specPath, body, 'utf8');
      } else {
        // assume inline YAML
        await fs.writeFile(specPath, definition, 'utf8');
      }

      // 3. Run OpenAPI generator
  

      ctx.logger.info(`Generating stubs using typescript-node`);

      // Use npx openapi-generator-cli (you can also vendor it into devDependencies)
      await execFileAsync(
        'npx',
        [
          '@openapitools/openapi-generator-cli@latest',
          'generate',
          '-i',
          specPath,
          '-g',
          'typescript-node',
          '-o',
          'generated',
        ],
        { cwd: ctx.workspacePath },
      );

      // 4. Move generated code into skeleton src/
      // Adjust paths according to your skeleton layout
      const generatedSrc = path.join(ctx.workspacePath, 'generated')


      const targetDir = path.join(ctx.workspacePath, 'src')
  

      await fs.ensureDir(targetDir);
      await fs.copy(generatedSrc, targetDir, { overwrite: true });

      // 5. Parse OpenAPI spec and generate Express routes
      ctx.logger.info('Generating Express routes from OpenAPI specification');
      
      const spec = await parseOpenAPISpec(specPath);
      const routesCode = generateExpressRoutes(spec);
      
      // 6. Update index.ts with generated routes
      const indexPath = path.join(ctx.workspacePath, 'src', 'index.ts');
      
      // Read existing index.ts
      let indexContent = await fs.readFile(indexPath, 'utf8');
      
      // Replace the TODO section with generated routes
      // Match from "// TODO:" comment to just before "app.listen"
      const todoPattern = /(\/\/ TODO:.*?)(\n\napp\.listen)/s;
      const replacement = `// Auto-generated API routes\n${routesCode}$2`;
      
      if (todoPattern.test(indexContent)) {
        indexContent = indexContent.replace(todoPattern, replacement);
      } else {
        // If no TODO section found, insert before app.listen
        const listenPattern = /(\n)(app\.listen\(PORT)/;
        if (listenPattern.test(indexContent)) {
          indexContent = indexContent.replace(listenPattern, `$1// Auto-generated API routes\n${routesCode}$1$2`);
        } else {
          // Fallback: append before the last line
          const lines = indexContent.split('\n');
          lines.splice(-1, 0, `// Auto-generated API routes\n${routesCode}`);
          indexContent = lines.join('\n');
        }
      }
      
      await fs.writeFile(indexPath, indexContent, 'utf8');

      ctx.logger.info('OpenAPI stubs generated and Express routes configured');
    },
  });
}
