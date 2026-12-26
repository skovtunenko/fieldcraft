# AI/LLM vendor logos (local change)

draw.io has no AI/LLM brand logos. `scripts/local_aiicons.py` returns a draw.io
style with the logo embedded in the diagram as a data URI. Nothing is fetched,
so the diagram renders the same offline and on any machine.

## Use

```bash
python3 <this-skill-dir>/scripts/local_aiicons.py --list
python3 <this-skill-dir>/scripts/local_aiicons.py "azure openai" --json
```

`--json` prints `{"slug", "name", "style", "width", "height"}`. Put `style`
into the `mxCell` and use a square geometry (48 x 48 by default); the label
goes below the logo.

```xml
<mxCell id="llm" value="Claude" style="<style from the script>" vertex="1" parent="1">
  <mxGeometry x="200" y="120" width="48" height="48" as="geometry"/>
</mxCell>
```

An unknown or ambiguous name exits with code 1 and lists the available logos.
Then use a labelled generic shape. Never reference a logo by URL:
`validate.py` fails such a diagram with `E-EXTERNAL-REF`.

## Available logos

OpenAI, Anthropic, Claude, Google Gemini, Azure AI Foundry (also "Azure
OpenAI"), Amazon Bedrock, Meta Llama, Mistral AI, Cohere, LangChain,
LangGraph, LangSmith, LlamaIndex, Hugging Face, Ollama, CrewAI.

## Where they come from

The SVG files in `data/local-ai-icons/` come from the npm package
`@lobehub/icons-static-svg` (lobe-icons, MIT, copyright LobeHub, license text in
`data/local-ai-icons-LICENSE.txt`); the version
and tarball integrity are in `data/local-ai-icons.json`. The logos are
trademarks of their owners and identify the products only. Before you put them
on client-facing material, check the design guide that applies.

`data/local-ai-icons.json` holds the sha256 of every file. The script refuses a
file whose hash does not match, and the import accepts only plain vector SVG
(no scripts, event handlers, foreign objects or external references).
To add a logo, see `python3 <this-skill-dir>/scripts/local_aiicons.py --help`.
