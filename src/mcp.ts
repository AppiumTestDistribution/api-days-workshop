import {
  McpServer,
  ResourceTemplate,
} from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express from "express";
import * as fs from "fs/promises";
import * as path from "path";
import { fileURLToPath } from "url";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

class DemoServer {
  private server: McpServer;

  constructor() {
    this.server = new McpServer({
      name: "demo-server",
      version: "1.0.0",
    });
    this.registerDefault();
  }

  registerDefault() {
    // Add an addition tool
    this.server.registerTool(
      "add",
      {
        title: "Addition Tool",
        description: "Add two numbers",
        inputSchema: { a: z.number(), b: z.number() },
        outputSchema: { result: z.number() },
      },
      async ({ a, b }) => {
        const output = { result: a + b };
        return {
          content: [{ type: "text", text: JSON.stringify(output) }],
          structuredContent: output,
        };
      }
    );

    // Add a dynamic greeting resource
    this.server.registerResource(
      "greeting",
      new ResourceTemplate("greeting://{name}", { list: undefined }),
      {
        title: "Greeting Resource", // Display name for UI
        description: "Dynamic greeting generator",
      },
      async (uri, { name }) => ({
        contents: [
          {
            uri: uri.href,
            text: `Hello, ${name}!`,
          },
        ],
      })
    );

    // Add a resource to read documents
    this.server.registerResource(
      "document",
      new ResourceTemplate("document://{fileName}", { list: undefined }),
      {
        title: "Document Reader",
        description: "Read documents from the resources/documents directory",
      },
      async (uri, { fileName }) => {
        if (typeof fileName !== "string") {
          return {
            contents: [
              {
                uri: uri.href,
                text: "File name must be a string.",
              },
            ],
          };
        }
        try {
          const filePath = path.join(
            __dirname,
            "..",
            "resources",
            "documents",
            fileName
          );
          const content = await fs.readFile(filePath, "utf-8");
          return {
            contents: [
              {
                uri: uri.href,
                text: content,
              },
            ],
          };
        } catch (error) {
          return {
            contents: [
              {
                uri: uri.href,
                text: `Error reading document: ${(error as Error).message}`,
              },
            ],
          };
        }
      }
    );
  }

  async run() {
    if (process.env.STDIO) {
      const transport = new StdioServerTransport();
      await this.server.connect(transport);
      console.error("WebDriverAgent MCP server running on stdio");
    } else {
      const app = express();
      app.use(express.json());

      app.post("/mcp", async (req, res) => {
        const transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: undefined,
          enableJsonResponse: true,
        });

        res.on("close", () => {
          transport.close();
        });

        await this.server.connect(transport);
        await transport.handleRequest(req, res, req.body);
      });

      const port = parseInt(process.env.PORT || "3001");
      app
        .listen(port, () => {
          console.log(`Demo MCP Server running on http://localhost:${port}/mcp`);
        })
        .on("error", (error) => {
          console.error("Server error:", error);
          process.exit(1);
        });
    }
  }
}

const server = new DemoServer();
server.run();
