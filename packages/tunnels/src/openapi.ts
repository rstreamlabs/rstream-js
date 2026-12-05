// See LICENSE file in the project root for license information.

import engineOpenApiSnapshot from "./engine-openapi.json";

export const engineOpenApiDocument = engineOpenApiSnapshot;
export const engineOpenApiJson = `${JSON.stringify(engineOpenApiDocument, null, 2)}\n`;
