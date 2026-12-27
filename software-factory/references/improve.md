# Local improvement

Use Node 22 from a trusted checkout. One writer. Review the suite, scope and cost unit before collecting data. Set a new suite identifier for each fixed input set. Pipe one JSON record per independent run into node <skill>/scripts/improve.mjs record SUITE. Example

    {"run":"trial-1","total":2,"passed":1,"failed":["ambiguous-preview"],"ms":315,"cost":0}

Use unique ASCII letters, digits, hyphens or underscores for identifiers. Cost is optional and must use one documented unit per comparison. Never record prompts, paths or secrets. Files are created exclusively under .factory/v068/improve/SUITE. Run node <skill>/scripts/improve.mjs rank SUITE to rank failures by frequency then affected time. Two distinct runs trigger a proposal. Affected time counts whole failing runs, can overlap between issues and does not estimate savings. Missing cost stays unknown.

The module also exports analyze(rows), train(source,rows) and decide(rows,required,checks). Rows include suite. Train is a pure transformation for the reviewed init case only. Require repeated ambiguous-preview and ambiguous-apply failures in suite init, verify the baseline digest separately and write only into an isolated copy. Unknown changes require a new reviewed recipe. Never execute event text.

Use independent frozen tests after training. Pass four fresh measurements in A1 B1 B2 A2 order for the same extended suite, required baseline failure IDs and boolean gates frozen, regression, fresh, restore, package and engine. The reviewed caller must compute these gates from files and observed results. The module cannot authenticate records. Reject exceptions and missing proof. A proposal requires owner review and never activates anything.
