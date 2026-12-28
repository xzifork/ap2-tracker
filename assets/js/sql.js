/* SQL-Labor – AP2 FIAE Tracker
 * Leichtgewichtige Mock-SQL-Engine.
 * Features: SELECT [DISTINCT] + WHERE + ORDER BY + LIMIT + Aggregationen,
 *           JOIN (INNER/LEFT/RIGHT) + GROUP BY + HAVING,
 *           String-Funktionen (UPPER/LOWER/LENGTH/SUBSTRING/CONCAT),
 *           Subqueries (skalar / IN),
 *           Transaktionen (BEGIN/COMMIT/ROLLBACK),
 *           DDL (CREATE/ALTER) + DML (INSERT/UPDATE/DELETE).
 */
(() => {
	/* ===========================================================
	 *  Mock-Datenbank (4 Tabellen für Joins)
	 * =========================================================== */
	const INITIAL_DB = {
		Mitarbeiter: {
			columns: [
				{ name: "ID", type: "INT", pk: true },
				{ name: "Name", type: "VARCHAR" },
				{ name: "AbtID", type: "INT" },
				{ name: "Abteilung", type: "VARCHAR" },
				{ name: "Gehalt", type: "INT" },
				{ name: "Eintritt", type: "DATE" },
			],
			rows: [
				{
					ID: 1,
					Name: "Anna Schmidt",
					AbtID: 1,
					Abteilung: "IT",
					Gehalt: 5500,
					Eintritt: "2020-03-15",
				},
				{
					ID: 2,
					Name: "Ben Yilmaz",
					AbtID: 1,
					Abteilung: "IT",
					Gehalt: 4800,
					Eintritt: "2021-07-01",
				},
				{
					ID: 3,
					Name: "Clara Weber",
					AbtID: 2,
					Abteilung: "Vertrieb",
					Gehalt: 4200,
					Eintritt: "2019-11-22",
				},
				{
					ID: 4,
					Name: "David Klein",
					AbtID: 3,
					Abteilung: "HR",
					Gehalt: 3900,
					Eintritt: "2022-01-10",
				},
				{
					ID: 5,
					Name: "Eva Müller",
					AbtID: 1,
					Abteilung: "IT",
					Gehalt: 6200,
					Eintritt: "2018-05-04",
				},
				{
					ID: 6,
					Name: "Felix Roth",
					AbtID: 2,
					Abteilung: "Vertrieb",
					Gehalt: 5100,
					Eintritt: "2020-09-12",
				},
				{
					ID: 7,
					Name: "Greta Hoffmann",
					AbtID: 4,
					Abteilung: "Marketing",
					Gehalt: 4700,
					Eintritt: "2023-02-20",
				},
				{
					ID: 8,
					Name: "Hannes Schulz",
					AbtID: 3,
					Abteilung: "HR",
					Gehalt: 4400,
					Eintritt: "2017-08-18",
				},
				{
					ID: 9,
					Name: "Ida Krüger",
					AbtID: 4,
					Abteilung: "Marketing",
					Gehalt: 5300,
					Eintritt: "2021-04-30",
				},
				{
					ID: 10,
					Name: "Jonas Wagner",
					AbtID: 1,
					Abteilung: "IT",
					Gehalt: 5800,
					Eintritt: "2019-06-25",
				},
			],
		},
		Abteilungen: {
			columns: [
				{ name: "AbtID", type: "INT", pk: true },
				{ name: "Name", type: "VARCHAR" },
				{ name: "Standort", type: "VARCHAR" },
				{ name: "LeiterID", type: "INT" },
			],
			rows: [
				{ AbtID: 1, Name: "IT", Standort: "Berlin", LeiterID: 5 },
				{ AbtID: 2, Name: "Vertrieb", Standort: "Hamburg", LeiterID: 6 },
				{ AbtID: 3, Name: "HR", Standort: "Berlin", LeiterID: 8 },
				{ AbtID: 4, Name: "Marketing", Standort: "München", LeiterID: 9 },
			],
		},
		Projekte: {
			columns: [
				{ name: "ProjektID", type: "INT", pk: true },
				{ name: "Titel", type: "VARCHAR" },
				{ name: "Budget", type: "INT" },
				{ name: "AbtID", type: "INT" },
			],
			rows: [
				{ ProjektID: 1, Titel: "Cloud-Migration", Budget: 120000, AbtID: 1 },
				{ ProjektID: 2, Titel: "Kampagne Q4", Budget: 45000, AbtID: 4 },
				{ ProjektID: 3, Titel: "Recruiting 2026", Budget: 30000, AbtID: 3 },
				{ ProjektID: 4, Titel: "Mobile App Redesign", Budget: 90000, AbtID: 1 },
				{ ProjektID: 5, Titel: "CRM-Erweiterung", Budget: 60000, AbtID: 2 },
			],
		},
		Zuordnungen: {
			columns: [
				{ name: "MitarbeiterID", type: "INT", pk: true },
				{ name: "ProjektID", type: "INT", pk: true },
				{ name: "Rolle", type: "VARCHAR" },
			],
			rows: [
				{ MitarbeiterID: 1, ProjektID: 1, Rolle: "Lead" },
				{ MitarbeiterID: 2, ProjektID: 1, Rolle: "Dev" },
				{ MitarbeiterID: 5, ProjektID: 1, Rolle: "Reviewer" },
				{ MitarbeiterID: 5, ProjektID: 4, Rolle: "Lead" },
				{ MitarbeiterID: 1, ProjektID: 4, Rolle: "Dev" },
				{ MitarbeiterID: 6, ProjektID: 5, Rolle: "Lead" },
				{ MitarbeiterID: 7, ProjektID: 2, Rolle: "Lead" },
				{ MitarbeiterID: 9, ProjektID: 2, Rolle: "Dev" },
				{ MitarbeiterID: 8, ProjektID: 3, Rolle: "Lead" },
			],
		},
	};

	let db = clone(INITIAL_DB);
	let txBackup = null;

	function clone(x) {
		return JSON.parse(JSON.stringify(x));
	}
	function reset() {
		db = clone(INITIAL_DB);
		txBackup = null;
	}
	function snapshot() {
		return clone(db);
	}

	/* ===========================================================
	 *  Lexer
	 * =========================================================== */
	// Entfernt "-- ..." bis Zeilenende, aber nicht innerhalb von Strings
	function stripLineComments(q) {
		return q.replace(/('[^']*'|"[^"]*")|--[^\n]*/g, (_m, str) => str || "");
	}
	// arith: Rechenzeichen + - / als Token liefern (für SET)
	function tokenize(q, arith = false) {
		const norm = stripLineComments(q).trim();
		if (!norm) return [];
		const re =
			/\s*([(),*;]|<>|!=|<=|>=|=|<|>|'[^']*'|"[^"]*"|[A-Za-z_ÄÖÜäöüß][A-Za-z0-9_ÄÖÜäöüß]*\.[A-Za-z_ÄÖÜäöüß][A-Za-z0-9_ÄÖÜäöüß]*|[A-Za-z_ÄÖÜäöüß][A-Za-z0-9_ÄÖÜäöüß]*|-?\d+(?:\.\d+)?|[+\-/])/g;
		const out = [];
		let m;
		while ((m = re.exec(norm)) !== null) {
			if (arith || !/^[+\-/]$/.test(m[1])) out.push(m[1]);
		}
		return out;
	}
	// Trennt an ';', aber nicht innerhalb von Strings
	function splitStatements(q) {
		const parts =
			stripLineComments(q).match(/(?:'[^']*'|"[^"]*"|[^;])+/g) || [];
		return parts.map((p) => p.trim()).filter(Boolean);
	}
	function isAgg(name) {
		const u = name.toUpperCase();
		return (
			u === "COUNT" || u === "SUM" || u === "AVG" || u === "MIN" || u === "MAX"
		);
	}
	function isStrFn(name) {
		const u = name.toUpperCase();
		return (
			u === "UPPER" ||
			u === "LOWER" ||
			u === "LENGTH" ||
			u === "SUBSTRING" ||
			u === "SUBSTR" ||
			u === "CONCAT"
		);
	}
	function unquote(s) {
		if (s == null) return s;
		if (
			(s.startsWith("'") && s.endsWith("'")) ||
			(s.startsWith('"') && s.endsWith('"'))
		)
			return s.substring(1, s.length - 1);
		return s;
	}
	function toNum(s) {
		if (typeof s === "number") return s;
		const n = parseFloat(s);
		return isNaN(n) ? null : n;
	}
	function cmpKey(v) {
		return v == null ? "\u0000" : String(v);
	}

	function colKey(r, cols) {
		return cols.map((c) => cmpKey(r[c])).join("|");
	}

	/* ===========================================================
	 *  WHERE-Ausdruck
	 * =========================================================== */
	function evalWhereExpr(tokens, row) {
		let i = 0;
		function peek() {
			return tokens[i];
		}
		function eat(t) {
			const x = peek();
			if (x && x.toUpperCase() === t.toUpperCase()) {
				i++;
				return true;
			}
			return false;
		}
		function parseOr() {
			let left = parseAnd();
			while (peek() && peek().toUpperCase() === "OR") {
				i++;
				left = left || parseAnd();
			}
			return left;
		}
		function parseAnd() {
			let left = parseAtom();
			while (peek() && peek().toUpperCase() === "AND") {
				i++;
				left = left && parseAtom();
			}
			return left;
		}
		function isCmpOp(t) {
			return (
				t === "=" ||
				t === "<>" ||
				t === "!=" ||
				t === "<" ||
				t === "<=" ||
				t === ">" ||
				t === ">="
			);
		}
		function parseAtom() {
			const a = peek();
			const b = tokens[i + 1];
			// Subquery: ( SELECT ... )
			if (a === "(" && b && b.toUpperCase() === "SELECT") {
				let depth = 1,
					j = i + 1;
				while (j < tokens.length && depth > 0) {
					if (tokens[j] === "(") depth++;
					else if (tokens[j] === ")") depth--;
					if (depth === 0) break;
					j++;
				}
				const inner = tokens.slice(i + 1, j);
				i = j + 1;
				const res = runSelectFromTokens(inner);
				const marker = { __subquery: res };
				// Wenn danach ein Vergleichsoperator folgt, diesen jetzt auswerten
				const opTok = tokens[i];
				if (opTok && isCmpOp(opTok)) {
					i++;
					const rhs = peek();
					i++;
					const leftVal = scalarOf(res);
					return compare(leftVal, opTok, unquote(rhs));
				}
				// IN-Marker für später
				return marker;
			}
			if (eat("(")) {
				const v = parseOr();
				eat(")");
				return v;
			}
			// Aggregations-/String-Funktion als Wert (in HAVING)
			if (a && isAgg(a) && b === "(") {
				const fn = a.toUpperCase();
				i += 2;
				const inner = [];
				while (i < tokens.length && tokens[i] !== ")") {
					inner.push(tokens[i]);
					i++;
				}
				i++;
				const key = fn + "(" + inner.join(" ").trim() + ")";
				const val = row[key] !== undefined ? row[key] : null;
				const opTok = tokens[i];
				if (opTok && isCmpOp(opTok)) {
					i++;
					const rhs = peek();
					i++;
					return compare(val, opTok, unquote(rhs));
				}
				return val != null;
			}
			if (a && a.toUpperCase() === "NOT" && b && b.toUpperCase() === "IS") {
				i += 2;
				return row[tokens[i++]] != null;
			}
			if (a && b && b.toUpperCase() === "IS") {
				const colTok = a;
				i += 2;
				const notKw = peek() && peek().toUpperCase() === "NOT";
				if (notKw) i++;
				const nullKw = peek() && peek().toUpperCase() === "NULL";
				if (nullKw) i++;
				return notKw ? row[colTok] != null : row[colTok] == null;
			}
			if (!a) return true;
			// Operator-Vergleich col op value
			if (b && isCmpOp(b)) {
				const col = a,
					op = b;
				i += 2;
				const valTok = peek();
				// Subquery direkt nach Operator?
				if (
					valTok === "(" &&
					tokens[i + 1] &&
					tokens[i + 1].toUpperCase() === "SELECT"
				) {
					let depth = 1,
						j = i + 1;
					while (j < tokens.length && depth > 0) {
						if (tokens[j] === "(") depth++;
						else if (tokens[j] === ")") depth--;
						if (depth === 0) break;
						j++;
					}
					const inner = tokens.slice(i + 1, j);
					i = j + 1;
					const res = runSelectFromTokens(inner);
					const scalar = scalarOf(res);
					return compare(row[col], op, scalar);
				}
				i++;
				let rhsVal;
				if (valTok && typeof valTok === "object" && valTok.__subquery)
					rhsVal = scalarOf(valTok.__subquery);
				else rhsVal = unquote(valTok);
				return compare(row[col], op, rhsVal);
			}
			// IN: muss im Kontext mit col davor aufgerufen werden (vom Caller)
			if (a && a.toUpperCase() === "IN") {
				i++;
				const sv = parseAtom();
				if (sv && typeof sv === "object" && sv.__subquery) {
					const vals = (sv.__subquery.rows || []).map(
						(r) => r[sv.__subquery.columns[0]],
					);
					return vals.includes(row["__in_target__"]);
				}
				return false;
			}
			// NOT EXISTS / EXISTS (subquery)
			if (a && a.toUpperCase() === "EXISTS") {
				i++;
				const sv = parseAtom();
				if (sv && typeof sv === "object" && sv.__subquery) {
					return (sv.__subquery.rows || []).length > 0;
				}
				return false;
			}
			if (a && a.toUpperCase() === "NOT" && b && b.toUpperCase() === "EXISTS") {
				i += 2;
				const sv = parseAtom();
				if (sv && typeof sv === "object" && sv.__subquery) {
					return (sv.__subquery.rows || []).length === 0;
				}
				return true;
			}
			if (/^[A-Za-z_ÄÖÜäöüß]/.test(a)) {
				i++;
				return !!row[a];
			}
			i++;
			return true;
		}
		// Wrapper für IN: vorher Spalte konsumieren
		if (tokens.length >= 3 && peek() && !isCmpOp(peek())) {
			// Prüfe auf "<col> IN (..)" am Anfang
			const col = peek();
			const tok2 = tokens[1];
			if (tok2 && tok2.toUpperCase() === "IN" && tokens[2] === "(") {
				i = 2; // jetzt bei (
				const sv = parseAtom(); // konsumiert (SELECT ...)
				if (sv && typeof sv === "object" && sv.__subquery) {
					const vals = (sv.__subquery.rows || []).map(
						(r) => r[sv.__subquery.columns[0]],
					);
					return vals.includes(row[col]);
				}
				return false;
			}
		}
		return parseOr();
	}

	function scalarOf(res) {
		if (!res || res.type !== "select" || !res.rows.length) return null;
		const cols = res.columns;
		if (cols.length === 1) return res.rows[0][cols[0]];
		return res.rows[0];
	}

	function compare(a, op, b) {
		if (op === "=") return String(a) === String(b);
		if (op === "<>" || op === "!=") return String(a) !== String(b);
		const an = toNum(a),
			bn = toNum(b);
		// Beide Zahlen: numerisch
		if (an != null && bn != null) {
			if (op === "<") return an < bn;
			if (op === "<=") return an <= bn;
			if (op === ">") return an > bn;
			if (op === ">=") return an >= bn;
		}
		// Beide Strings (keiner parsebar als Zahl): lexikografisch
		if (an == null && bn == null) {
			const A = String(a),
				B = String(b);
			if (op === "<") return A < B;
			if (op === "<=") return A <= B;
			if (op === ">") return A > B;
			if (op === ">=") return A >= B;
		}
		// Gemischt (Zahl vs. String oder umgekehrt): kein sinnvoller Vergleich
		return false;
	}

	function scalarOf(res) {
		if (res.type !== "select" || !res.rows.length) return null;
		const cols = res.columns;
		if (cols.length === 1) return res.rows[0][cols[0]];
		return res.rows[0]; // erste Zeile, mehrere Spalten
	}

	/* ===========================================================
	 *  SELECT-Parser (mit JOIN)
	 * =========================================================== */
	function runSelect(q) {
		return runSelectFromTokens(tokenize(q));
	}

	function combineSets(left, right, op) {
		// Spalten müssen übereinstimmen
		if (left.columns.length !== right.columns.length) {
			return {
				error: `UNION: Spaltenanzahl unterschiedlich (${left.columns.length} vs ${right.columns.length})`,
			};
		}
		const isUnion = op.startsWith("UNION");
		const isIntersect = op.startsWith("INTERSECT");
		const isExcept = op.startsWith("EXCEPT");
		const isUnionAll = op === "UNION ALL";
		const merged = [];
		const seen = new Set();
		function pushAll(rows, cols) {
			for (const r of rows) {
				const k = cols.map((c) => String(r[c])).join("|");
				if (isUnionAll || !seen.has(k)) {
					seen.add(k);
					merged.push(r);
				}
			}
		}
		if (isUnion) {
			pushAll(left.rows, left.columns);
			pushAll(right.rows, right.columns);
		} else if (isIntersect) {
			for (const r of left.rows) {
				const k = left.columns.map((c) => String(r[c])).join("|");
				if (
					right.rows.some(
						(rr) => right.columns.map((c) => String(rr[c])).join("|") === k,
					)
				) {
					if (!seen.has(k)) {
						seen.add(k);
						merged.push(r);
					}
				}
			}
		} else if (isExcept) {
			for (const r of left.rows) {
				const k = left.columns.map((c) => String(r[c])).join("|");
				if (
					!right.rows.some(
						(rr) => right.columns.map((c) => String(rr[c])).join("|") === k,
					)
				) {
					if (!seen.has(k)) {
						seen.add(k);
						merged.push(r);
					}
				}
			}
		}
		return { type: "select", columns: left.columns, rows: merged };
	}

	function runSelectFromTokens(tokens) {
		if (!tokens.length) return { error: "Leere Abfrage" };
		if (tokens[0].toUpperCase() !== "SELECT")
			return { error: "Erwartete SELECT" };
		let i = 1;

		let distinct = false;
		if (tokens[i] && tokens[i].toUpperCase() === "DISTINCT") {
			distinct = true;
			i++;
		}

		const selectCols = [];
		while (i < tokens.length && tokens[i].toUpperCase() !== "FROM") {
			const t = tokens[i];
			if (t === ",") {
				i++;
				continue;
			}
			if (t === "*") {
				selectCols.push({ kind: "star" });
				i++;
				continue;
			}
			if (isAgg(t) && tokens[i + 1] === "(") {
				const fn = t.toUpperCase();
				i += 2;
				const inner = [];
				while (i < tokens.length && tokens[i] !== ")") {
					inner.push(tokens[i]);
					i++;
				}
				i++;
				let aggAlias = null;
				if (tokens[i] && tokens[i].toUpperCase() === "AS") {
					i++;
					aggAlias = tokens[i];
					i++;
				}
				selectCols.push({
					kind: "agg",
					fn,
					arg: inner.join(" ").trim(),
					alias: aggAlias,
				});
				continue;
			}
			if (isStrFn(t) && tokens[i + 1] === "(") {
				const fn = t.toUpperCase();
				i += 2;
				const inner = [];
				while (i < tokens.length && tokens[i] !== ")") {
					inner.push(tokens[i]);
					i++;
				}
				i++;
				let alias = null;
				if (tokens[i] && tokens[i].toUpperCase() === "AS") {
					i++;
					alias = tokens[i];
					i++;
				}
				selectCols.push({ kind: "strfn", fn, args: inner, alias });
				continue;
			}
			const colName = t;
			i++;
			// CASE WHEN ... THEN ... [ELSE ...] END
			if (t && t.toUpperCase() === "CASE") {
				const branches = [];
				let elseVal = null;
				while (i < tokens.length) {
					if (tokens[i].toUpperCase() === "END") {
						i++;
						break;
					}
					if (tokens[i].toUpperCase() !== "WHEN")
						return { error: "CASE: WHEN erwartet" };
					i++; // WHEN
					// Lese Bedingung bis THEN
					const condTokens = [];
					while (i < tokens.length && tokens[i].toUpperCase() !== "THEN") {
						condTokens.push(tokens[i]);
						i++;
					}
					if (!tokens[i]) return { error: "CASE: THEN erwartet" };
					i++; // THEN
					const valTokens = [];
					while (
						i < tokens.length &&
						!["ELSE", "END", "WHEN"].includes(tokens[i].toUpperCase())
					) {
						valTokens.push(tokens[i]);
						i++;
					}
					branches.push({
						condTokens,
						val: unquote(valTokens.join(" ").trim()),
					});
					if (tokens[i] && tokens[i].toUpperCase() === "ELSE") {
						i++;
						const ev = [];
						while (
							i < tokens.length &&
							!["END", "WHEN"].includes(tokens[i].toUpperCase())
						) {
							ev.push(tokens[i]);
							i++;
						}
						elseVal = unquote(ev.join(" ").trim());
					}
				}
				let alias = null;
				if (tokens[i] && tokens[i].toUpperCase() === "AS") {
					i++;
					alias = tokens[i];
					i++;
				}
				selectCols.push({ kind: "case", branches, elseVal, alias });
				continue;
			}
			if (tokens[i] && tokens[i].toUpperCase() === "AS") {
				i++;
				selectCols.push({ kind: "col", col: colName, alias: tokens[i] });
				i++;
			} else selectCols.push({ kind: "col", col: colName, alias: null });
		}
		if (tokens[i] && tokens[i].toUpperCase() === "FROM") i++;

		// Tabellen + JOINs
		if (!tokens[i]) return { error: "Erwartete Tabelle nach FROM" };
		const aliases = {}; // alias -> table
		function isJoinKeyword(tok) {
			const u = tok.toUpperCase();
			return [
				"INNER",
				"LEFT",
				"RIGHT",
				"JOIN",
				"WHERE",
				"ORDER",
				"GROUP",
				"HAVING",
				"LIMIT",
				";",
			].includes(u);
		}
		const mainTable = tokens[i];
		const table = db[mainTable];
		i++;
		if (!db[mainTable])
			return { error: `Tabelle '${mainTable}' existiert nicht` };
		// optional Alias
		if (
			tokens[i] &&
			!isJoinKeyword(tokens[i]) &&
			!["AS", "ON"].includes(tokens[i].toUpperCase())
		) {
			aliases[tokens[i]] = mainTable;
			i++;
		}

		const joins = []; // {type, table, onLeft, onRight}
		while (
			i < tokens.length &&
			["INNER", "LEFT", "RIGHT", "JOIN"].includes(tokens[i].toUpperCase())
		) {
			let joinType = "INNER";
			if (tokens[i].toUpperCase() === "INNER") {
				joinType = "INNER";
				i++;
			} else if (tokens[i].toUpperCase() === "LEFT") {
				joinType = "LEFT";
				i++;
				if (tokens[i] && tokens[i].toUpperCase() === "OUTER") i++;
			} else if (tokens[i].toUpperCase() === "RIGHT") {
				joinType = "RIGHT";
				i++;
				if (tokens[i] && tokens[i].toUpperCase() === "OUTER") i++;
			}
			if (tokens[i] && tokens[i].toUpperCase() === "JOIN") i++;
			const joinTbl = tokens[i];
			i++;
			if (!db[joinTbl])
				return { error: `Tabelle '${joinTbl}' existiert nicht` };
			if (
				tokens[i] &&
				!isJoinKeyword(tokens[i]) &&
				!["AS", "ON"].includes(tokens[i].toUpperCase())
			) {
				aliases[tokens[i]] = joinTbl;
				i++;
			}
			if (!(tokens[i] && tokens[i].toUpperCase() === "ON"))
				return { error: "Erwartete ON nach JOIN" };
			i++;
			const left = tokens[i];
			i++;
			if (!(tokens[i] === "=")) return { error: "Erwartete = in JOIN ON" };
			i++;
			const right = tokens[i];
			i++;
			joins.push({ type: joinType, table: joinTbl, left, right });
		}
		function resolveCol(row, ref) {
			if (ref.includes(".")) {
				const [a, c] = ref.split(".");
				const tbl = aliases[a] || a;
				if (row[`${tbl}.${c}`] !== undefined) return row[`${tbl}.${c}`];
				if (row[c] !== undefined) return row[c];
				return row[ref];
			}
			return row[ref];
		}
		function resolveTokens(toks) {
			return toks.map((t) => {
				if (t.includes(".") && !t.startsWith("'") && !t.startsWith('"')) {
					const [a, c] = t.split(".");
					if (aliases[a]) return `${aliases[a]}.${c}`;
				}
				return t;
			});
		}

		// WHERE
		let rows = cartesianWithJoins(mainTable, joins, aliases);
		if (tokens[i] && tokens[i].toUpperCase() === "WHERE") {
			i++;
			const start = i;
			while (
				i < tokens.length &&
				tokens[i] !== ";" &&
				!["GROUP", "ORDER", "LIMIT", "HAVING"].includes(tokens[i].toUpperCase())
			)
				i++;
			const whereTokens = resolveTokens(tokens.slice(start, i));
			rows = rows.filter((r) => evalWhereExpr(whereTokens, r));
		}

		// GROUP BY
		let groupCols = null;
		if (tokens[i] && tokens[i].toUpperCase() === "GROUP") {
			i++;
			if (tokens[i] && tokens[i].toUpperCase() === "BY") i++;
			groupCols = [];
			while (
				i < tokens.length &&
				tokens[i] !== ";" &&
				!["ORDER", "LIMIT", "HAVING"].includes(tokens[i].toUpperCase())
			) {
				if (tokens[i] !== ",") groupCols.push(resolveTokens([tokens[i]])[0]);
				i++;
			}
		}
		let havingTokens = null;
		if (tokens[i] && tokens[i].toUpperCase() === "HAVING") {
			i++;
			const start = i;
			while (
				i < tokens.length &&
				tokens[i] !== ";" &&
				!["ORDER", "LIMIT"].includes(tokens[i].toUpperCase())
			)
				i++;
			havingTokens = resolveTokens(tokens.slice(start, i));
		}

		// ORDER BY
		if (tokens[i] && tokens[i].toUpperCase() === "ORDER") {
			i++;
			if (tokens[i] && tokens[i].toUpperCase() === "BY") i++;
			const col = resolveTokens([tokens[i]])[0];
			i++;
			let dir = 1;
			if (
				tokens[i] &&
				(tokens[i].toUpperCase() === "DESC" ||
					tokens[i].toUpperCase() === "ASC")
			) {
				dir = tokens[i].toUpperCase() === "DESC" ? -1 : 1;
				i++;
			}
			rows.sort((a, b) => {
				const av = resolveCol(a, col),
					bv = resolveCol(b, col);
				if (av == null && bv == null) return 0;
				if (av == null) return 1;
				if (bv == null) return -1;
				if (typeof av === "number" && typeof bv === "number")
					return (av - bv) * dir;
				return String(av).localeCompare(String(bv)) * dir;
			});
		}
		if (tokens[i] && tokens[i].toUpperCase() === "LIMIT") {
			i++;
			const n = parseInt(tokens[i], 10);
			if (!isNaN(n)) rows = rows.slice(0, n);
		}

		// Projektion + ggf. Aggregation
		const hasAgg = selectCols.some((c) => c.kind === "agg");
		let outColumns = [];
		let outRows = [];

		// Spalten-Referenzen in selectCols resolvieren
		const projCols = selectCols.map((c) => ({
			...c,
			col: c.col ? resolveTokens([c.col])[0] : c.col,
			arg: c.arg ? resolveTokens([c.arg])[0] : c.arg,
		}));

		if (groupCols) {
			const groups = new Map();
			for (const row of rows) {
				const key = groupCols.map((c) => cmpKey(resolveCol(row, c))).join("|");
				if (!groups.has(key)) groups.set(key, []);
				groups.get(key).push(row);
			}
			for (const [, groupRows] of groups) {
				// Aggregat-Sample für CASE WHEN / HAVING vorbauen
				const sample = Object.assign({}, groupRows[0]);
				for (const sel of projCols) {
					if (sel.kind === "agg")
						sample[sel.alias || sel.fn + "(" + (sel.arg || "*") + ")"] =
							computeAgg(sel, groupRows);
				}
				if (havingTokens && !evalWhereExpr(havingTokens, sample)) continue;
				const proj = {};
				for (const sel of projCols) {
					if (sel.kind === "star") Object.assign(proj, groupRows[0]);
					else if (sel.kind === "col")
						proj[sel.alias || sel.col] = resolveCol(groupRows[0], sel.col);
					else if (sel.kind === "agg")
						proj[sel.alias || sel.fn + "(" + (sel.arg || "*") + ")"] =
							computeAgg(sel, groupRows);
					else if (sel.kind === "strfn")
						proj[sel.alias || sel.fn] = applyStrFn(sel, sample);
					else if (sel.kind === "case")
						proj[sel.alias || "case"] = applyCase(sel, sample, groupRows);
				}
				outRows.push(proj);
			}
			outColumns = projCols.map(
				(c) =>
					c.alias ||
					(c.kind === "agg"
						? c.fn + "(" + (c.arg || "*") + ")"
						: c.kind === "strfn"
							? c.fn
							: c.kind === "case"
								? "case"
								: c.col),
			);
			if (selectCols.length === 1 && selectCols[0].kind === "star") {
				outColumns = table.columns.map((c) => c.name);
			}
		} else if (hasAgg) {
			const aggRow = {};
			for (const sel of projCols) {
				if (sel.kind !== "agg")
					return { error: `Gemischte Spalten/AGG nicht erlaubt: '${sel.col}'` };
				const label = sel.alias || sel.fn + "(" + (sel.arg || "*") + ")";
				aggRow[label] = computeAgg(sel, rows);
				outColumns.push(label);
			}
			outRows.push(aggRow);
		} else {
			const projected = [];
			for (const r of rows) {
				const proj = {};
				for (const sel of projCols) {
					if (sel.kind === "star") Object.assign(proj, r);
					else if (sel.kind === "col")
						proj[sel.alias || sel.col] = resolveCol(r, sel.col);
					else if (sel.kind === "strfn")
						proj[sel.alias || sel.fn] = applyStrFn(sel, r);
					else if (sel.kind === "case")
						proj[sel.alias || "case"] = applyCase(sel, r);
				}
				projected.push(proj);
			}
			outRows = projected;
			outColumns = projCols.map(
				(c) =>
					c.alias ||
					(c.kind === "strfn" ? c.fn : c.kind === "case" ? "case" : c.col),
			);
			if (selectCols.length === 1 && selectCols[0].kind === "star") {
				outColumns = table.columns.map((c) => c.name);
			}
		}

		if (distinct) {
			const seen = new Set();
			const uniq = [];
			for (const r of outRows) {
				const key = colKey(r, outColumns);
				if (!seen.has(key)) {
					seen.add(key);
					uniq.push(r);
				}
			}
			outRows = uniq;
		}

		return { type: "select", columns: outColumns, rows: outRows };
	}

	function cartesianWithJoins(mainTable, joins, aliases) {
		const main = db[mainTable];
		if (!joins.length) return main.rows.slice();
		function resolveKey(row, ref) {
			if (ref.includes(".")) {
				const [a, c] = ref.split(".");
				const tbl = aliases[a] || a;
				if (row[`${tbl}.${c}`] !== undefined) return row[`${tbl}.${c}`];
			}
			return row[ref];
		}
		let result = main.rows.map((r) => wrapRow(mainTable, r));
		for (const j of joins) {
			const right = db[j.table];
			const next = [];
			for (const l of result) {
				let matched = false;
				for (const r of right.rows) {
					const rw = wrapRow(j.table, r);
					const merged = Object.assign({}, l, rw);
					const lv = resolveKey(l, j.left);
					const rv = resolveKey(rw, j.right);
					if (cmpKey(lv) === cmpKey(rv)) {
						next.push(merged);
						matched = true;
					}
				}
				if (!matched && j.type === "LEFT") next.push(Object.assign({}, l));
			}
			result = next;
		}
		return result;
	}
	function wrapRow(tbl, row) {
		const out = {};
		for (const k in row) out[`${tbl}.${k}`] = row[k];
		out[tbl] = row; // nackter Zugriff
		return out;
	}

	function applyCase(sel, rowOrGroup, rows) {
		// rowOrGroup ist entweder ein einzelner Row (bei SELECT ohne GROUP BY)
		// oder die Sample-Row bei GROUP BY. rows ist (optional) das Group-Array.
		// Falls ein Aggregat in den Branches vorkommt, muss rows vorhanden sein,
		// sonst können wir keine Aggregat-Samples bauen.
		const target = rowOrGroup;
		if (rows) {
			for (const br of sel.branches) {
				// Suche AGG(name)-Referenzen in den condTokens
				for (let k = 0; k < br.condTokens.length - 2; k++) {
					const tk = br.condTokens[k];
					if (isAgg(tk) && br.condTokens[k + 1] === "(") {
						const fn = tk.toUpperCase();
						const inner = [];
						let m = k + 2;
						while (m < br.condTokens.length && br.condTokens[m] !== ")") {
							inner.push(br.condTokens[m]);
							m++;
						}
						const arg = inner.join(" ").trim();
						const key = fn + "(" + (arg || "*") + ")";
						if (target[key] === undefined) {
							target[key] = computeAgg({ kind: "agg", fn, arg }, rows);
						}
					}
				}
			}
		}
		for (const br of sel.branches) {
			if (evalWhereExpr(br.condTokens, target)) return br.val;
		}
		return sel.elseVal;
	}

	function applyStrFn(sel, row) {
		const fn = sel.fn;
		const args = sel.args;
		function getArg(t) {
			if (t.startsWith("'") && t.endsWith("'")) return unquote(t);
			if (row && row[t] != null) return row[t];
			const n = toNum(t);
			if (n != null) return n;
			return t;
		}
		if (fn === "UPPER") return String(getArg(args[0])).toUpperCase();
		if (fn === "LOWER") return String(getArg(args[0])).toLowerCase();
		if (fn === "LENGTH") return String(getArg(args[0])).length;
		if (fn === "SUBSTRING" || fn === "SUBSTR") {
			const s = String(getArg(args[0]));
			const start = toNum(args[1]) || 1;
			const len = args[2] != null ? toNum(args[2]) : undefined;
			return len != null
				? s.substring(start - 1, start - 1 + len)
				: s.substring(start - 1);
		}
		if (fn === "CONCAT") return args.map(getArg).map(String).join("");
		return null;
	}

	function computeAgg(sel, rows) {
		const fn = sel.fn,
			arg = sel.arg;
		// Versuche zuerst qualified (alias.col) → Tabelle.col
		function lookup(r, ref) {
			if (ref.includes(".")) {
				const [a, c] = ref.split(".");
				if (r[`${a}.${c}`] !== undefined) return r[`${a}.${c}`];
				if (r[c] !== undefined) return r[c];
			}
			return r[ref];
		}
		if (fn === "COUNT") {
			if (!arg || arg === "*") return rows.length;
			return rows.filter((r) => lookup(r, arg) != null).length;
		}
		const nums = rows
			.map((r) => toNum(lookup(r, arg)))
			.filter((v) => v != null);
		if (!nums.length) return null;
		if (fn === "SUM") return nums.reduce((a, b) => a + b, 0);
		if (fn === "AVG") return nums.reduce((a, b) => a + b, 0) / nums.length;
		if (fn === "MIN") return Math.min(...nums);
		if (fn === "MAX") return Math.max(...nums);
		return null;
	}

	/* ===========================================================
	 *  DDL / DML
	 * =========================================================== */
	function runCreate(q) {
		const tokens = tokenize(q);
		if (
			tokens[0].toUpperCase() !== "CREATE" ||
			tokens[1].toUpperCase() !== "TABLE"
		)
			return { error: "Erwartete CREATE TABLE" };
		const name = tokens[2];
		let i = 3;
		if (tokens[i] !== "(") return { error: "Erwartete '('" };
		i++;
		const cols = [];
		let cur = "";
		while (i < tokens.length && tokens[i] !== ")") {
			cur += (cur ? " " : "") + tokens[i];
			i++;
			if (tokens[i] === "," || tokens[i] === ")") {
				const m = cur
					.trim()
					.match(/^([A-Za-z_ÄÖÜäöüß]+)\s+([A-Za-z]+)(\s+PRIMARY\s+KEY)?$/i);
				if (m) cols.push({ name: m[1], type: m[2].toUpperCase(), pk: !!m[3] });
				if (tokens[i] === ",") i++;
				cur = "";
			}
		}
		db[name] = { columns: cols, rows: [] };
		return {
			type: "ddl",
			message: `Tabelle '${name}' angelegt (${cols.length} Spalten).`,
		};
	}

	function runAlter(q) {
		const tokens = tokenize(q);
		if (
			tokens[0].toUpperCase() !== "ALTER" ||
			tokens[1].toUpperCase() !== "TABLE"
		)
			return { error: "Erwartete ALTER TABLE" };
		const name = tokens[2];
		if (!db[name]) return { error: `Tabelle '${name}' existiert nicht` };
		if (tokens[3].toUpperCase() !== "ADD") return { error: "ADD erwartet" };
		if (tokens[4].toUpperCase() !== "COLUMN")
			return { error: "COLUMN erwartet" };
		const colName = tokens[5];
		const colType = (tokens[6] || "VARCHAR").toUpperCase();
		db[name].columns.push({ name: colName, type: colType });
		return {
			type: "ddl",
			message: `Spalte '${colName}' zu '${name}' hinzugefügt.`,
		};
	}

	function runInsert(q) {
		const tokens = tokenize(q);
		if (
			tokens[0].toUpperCase() !== "INSERT" ||
			tokens[1].toUpperCase() !== "INTO"
		)
			return { error: "Erwartete INSERT INTO" };
		const name = tokens[2];
		if (!db[name]) return { error: `Tabelle '${name}' existiert nicht` };
		let i = 3;
		let cols = null;
		if (tokens[i] === "(") {
			i++;
			cols = [];
			while (i < tokens.length && tokens[i] !== ")") {
				if (tokens[i] !== ",") cols.push(tokens[i]);
				i++;
			}
			i++;
		}
		if (tokens[i].toUpperCase() !== "VALUES")
			return { error: "VALUES erwartet" };
		i++;
		// Multi-row INSERT: (...), (...), (...)
		const rows = [];
		while (i < tokens.length) {
			if (tokens[i] !== "(") return { error: "(' erwartet" };
			i++;
			const vals = [];
			let cur = "";
			while (i < tokens.length && tokens[i] !== ")") {
				if (tokens[i] === ",") {
					vals.push(unquote(cur.trim()));
					cur = "";
					i++;
					continue;
				}
				cur += (cur ? " " : "") + tokens[i];
				i++;
			}
			vals.push(unquote(cur.trim()));
			if (i < tokens.length && tokens[i] === ")") i++;
			const row = {};
			const useCols = cols || db[name].columns.map((c) => c.name);
			for (let j = 0; j < useCols.length; j++) {
				row[useCols[j]] =
					toNum(vals[j]) != null && /^-?\d+(\.\d+)?$/.test(vals[j])
						? toNum(vals[j])
						: vals[j];
			}
			rows.push(row);
			if (tokens[i] === ",") {
				i++;
				continue;
			}
			break;
		}
		for (const r of rows) db[name].rows.push(r);
		return {
			type: "dml",
			message: `${rows.length} Zeile(n) in '${name}' eingefügt.`,
			rows: db[name].rows.length,
		};
	}

	function runUpdate(q) {
		const tokens = tokenize(q, true);
		if (tokens[0].toUpperCase() !== "UPDATE")
			return { error: "Erwartete UPDATE" };
		const name = tokens[1];
		if (!db[name]) return { error: `Tabelle '${name}' existiert nicht` };
		let i = 2;
		if (tokens[i].toUpperCase() !== "SET") return { error: "SET erwartet" };
		i++;
		const sets = []; // {col, expr}
		while (i < tokens.length && tokens[i].toUpperCase() !== "WHERE") {
			const col = tokens[i];
			i++;
			if (tokens[i] !== "=") return { error: "Erwartete = in SET" };
			i++;
			const start = i;
			while (
				i < tokens.length &&
				tokens[i] !== "," &&
				tokens[i].toUpperCase() !== "WHERE"
			)
				i++;
			const expr = tokens.slice(start, i);
			// "Gehalt -100": Lexer liefert -100 als eine Zahl
			if (expr.length === 2 && /^-\d/.test(expr[1])) expr.splice(1, 0, "+");
			if (
				expr.length !== 1 &&
				!(expr.length === 3 && /^[+\-*/]$/.test(expr[1]))
			)
				return { error: `Ungültiger Ausdruck in SET: '${expr.join(" ")}'` };
			sets.push({ col, expr });
			if (tokens[i] === ",") i++;
		}
		let rows = db[name].rows;
		if (tokens[i] && tokens[i].toUpperCase() === "WHERE") {
			const whereTokens = tokens.slice(i + 1);
			rows = rows.filter((row) => evalWhereExpr(whereTokens, row));
		}
		for (const row of rows) {
			const change = {};
			for (const { col, expr } of sets) change[col] = evalSetExpr(expr, row);
			Object.assign(row, change);
		}
		return {
			type: "dml",
			message: `${rows.length} Zeile(n) aktualisiert.`,
			rows: rows.length,
		};
	}

	// Wert rechts vom = in SET: Literal, Spalte oder eine Rechnung (a + b)
	function evalSetExpr([left, op, right], row) {
		function value(t) {
			if (/^-?\d+(\.\d+)?$/.test(t)) return toNum(t);
			return row[t] !== undefined ? row[t] : unquote(t);
		}
		if (!op) return value(left);
		const a = toNum(value(left)),
			b = toNum(value(right));
		if (a == null || b == null) return null;
		if (op === "+") return a + b;
		if (op === "-") return a - b;
		if (op === "*") return a * b;
		return b === 0 ? null : a / b;
	}

	function runDelete(q) {
		const tokens = tokenize(q);
		if (
			tokens[0].toUpperCase() !== "DELETE" ||
			tokens[1].toUpperCase() !== "FROM"
		)
			return { error: "Erwartete DELETE FROM" };
		const name = tokens[2];
		if (!db[name]) return { error: `Tabelle '${name}' existiert nicht` };
		let i = 3;
		const before = db[name].rows.length;
		if (tokens[i] && tokens[i].toUpperCase() === "WHERE") {
			i++;
			const start = i;
			while (i < tokens.length && tokens[i] !== ";") i++;
			db[name].rows = db[name].rows.filter(
				(row) => !evalWhereExpr(tokens.slice(start, i), row),
			);
		} else {
			db[name].rows = [];
		}
		return {
			type: "dml",
			message: `${before - db[name].rows.length} Zeile(n) gelöscht.`,
			rows: before - db[name].rows.length,
		};
	}

	/* ===========================================================
	 *  Transaktionen (beginnen via execute-Befehl)
	 * =========================================================== */
	// before/after: Stand vor BEGIN und am Ende der Transaktion (für verify)
	function commitTx() {
		const before = txBackup;
		txBackup = null;
		return {
			type: "tx",
			action: "COMMIT",
			message: "Transaktion committed.",
			before,
			after: clone(db),
		};
	}
	function rollbackTx() {
		const before = txBackup,
			after = db;
		if (txBackup) db = txBackup;
		txBackup = null;
		return {
			type: "tx",
			action: "ROLLBACK",
			message: "Transaktion zurückgerollt.",
			before,
			after,
		};
	}
	function beginTx() {
		txBackup = clone(db);
		return {
			type: "tx",
			action: "BEGIN",
			message: "Transaktion gestartet.",
		};
	}

	/* ===========================================================
	 *  Public API
	 * =========================================================== */
	// Führt alle Anweisungen der Reihe nach aus, bis zum ersten Fehler.
	// Liefert ein Ergebnis pro Anweisung.
	function executeAll(q) {
		const results = [];
		for (const stmt of splitStatements(q || "")) {
			const res = executeStatement(stmt);
			results.push(res);
			if (res.error) break;
		}
		return results.length ? results : [{ error: "Leere Abfrage" }];
	}
	function execute(q) {
		return executeAll(q).pop();
	}
	function executeStatement(q) {
		const upper = q.trim().toUpperCase();
		if (upper === "COMMIT") return commitTx();
		if (upper === "ROLLBACK") return rollbackTx();
		if (
			upper === "BEGIN" ||
			upper === "BEGIN TRANSACTION" ||
			upper === "START TRANSACTION"
		)
			return beginTx();
		const u = q.trim().toUpperCase();
		if (u.startsWith("SELECT")) {
			// UNION/INTERSECT/EXCEPT
			const setMatch = q.match(
				/^(.*?)\s+(UNION(?:\s+ALL)?|INTERSECT|EXCEPT)\s+(.*)$/is,
			);
			if (setMatch) {
				const [, leftQ, op, rightQ] = setMatch;
				const left = runSelect(leftQ);
				if (left.error) return left;
				const right = runSelect(rightQ);
				if (right.error) return right;
				return combineSets(left, right, op.trim().toUpperCase());
			}
			return runSelect(q);
		}
		if (u.startsWith("CREATE TABLE")) return runCreate(q);
		if (u.startsWith("ALTER TABLE")) return runAlter(q);
		if (u.startsWith("INSERT")) return runInsert(q);
		if (u.startsWith("UPDATE")) return runUpdate(q);
		if (u.startsWith("DELETE")) return runDelete(q);
		return { error: "Nicht unterstützter Befehl: " + q.split(/\s+/)[0] };
	}

	/* ===========================================================
	 *  Tasks (Stufe 1 → 3)
	 * =========================================================== */
	// Hat die Transaktion genau die IT-Gehälter um `amount` erhöht?
	// Vergleicht mit der Musterlösung auf dem Stand vor BEGIN.
	function raisedItSalaries(r, amount) {
		if (!r.before) return false;
		const current = db;
		db = clone(r.before);
		runUpdate(
			`UPDATE Mitarbeiter SET Gehalt = Gehalt + ${amount} WHERE Abteilung = 'IT'`,
		);
		const expected = db;
		db = current;
		return JSON.stringify(r.after) === JSON.stringify(expected);
	}
	const TASKS = [
		// ---------- Stufe 1 ----------
		{
			id: 1,
			level: "Stufe 1",
			title: "SELECT *",
			prompt: "Zeige alle Mitarbeiter an.",
			hint: "SELECT * FROM Mitarbeiter;",
			solution: "SELECT * FROM Mitarbeiter;",
			verify: (r) => r.type === "select" && r.rows.length === 10,
		},
		{
			id: 2,
			level: "Stufe 1",
			title: "WHERE-Filter",
			prompt: "Welche Mitarbeiter haben ein Gehalt von mehr als 5000?",
			hint: "SELECT Name, Gehalt FROM Mitarbeiter WHERE Gehalt > 5000;",
			solution: "SELECT Name, Gehalt FROM Mitarbeiter WHERE Gehalt > 5000;",
			verify: (r) => r.type === "select" && r.rows.length === 5,
		},
		{
			id: 3,
			level: "Stufe 1",
			title: "ORDER BY + LIMIT",
			prompt: "Top 3 nach Gehalt (Name + Gehalt).",
			hint: "SELECT Name, Gehalt FROM Mitarbeiter ORDER BY Gehalt DESC LIMIT 3;",
			solution:
				"SELECT Name, Gehalt FROM Mitarbeiter ORDER BY Gehalt DESC LIMIT 3;",
			verify: (r) =>
				r.type === "select" &&
				r.rows.length === 3 &&
				r.rows[0]["Gehalt"] === 6200,
		},
		{
			id: 4,
			level: "Stufe 1",
			title: "GROUP BY + COUNT",
			prompt: "Wie viele Mitarbeiter hat jede Abteilung?",
			hint: "SELECT Abteilung, COUNT(*) FROM Mitarbeiter GROUP BY Abteilung;",
			solution:
				"SELECT Abteilung, COUNT(*) FROM Mitarbeiter GROUP BY Abteilung;",
			verify: (r) =>
				r.type === "select" &&
				r.rows.some((x) => x["Abteilung"] === "IT" && x["COUNT(*)"] === 4),
		},

		// ---------- Stufe 2 ----------
		{
			id: 5,
			level: "Stufe 2",
			title: "INNER JOIN",
			prompt:
				"Liste alle Mitarbeiter zusammen mit ihrer Abteilung und dem Standort.",
			hint: "SELECT m.Name, a.Name AS Abteilung, a.Standort FROM Mitarbeiter m INNER JOIN Abteilungen a ON m.AbtID = a.AbtID;",
			solution:
				"SELECT m.Name, a.Name AS Abteilung, a.Standort FROM Mitarbeiter m INNER JOIN Abteilungen a ON m.AbtID = a.AbtID;",
			verify: (r) =>
				r.type === "select" &&
				r.rows.length >= 1 &&
				(r.rows[0]["Standort"] != null ||
					r.rows[0]["Abteilungen.Standort"] != null),
		},
		{
			id: 6,
			level: "Stufe 2",
			title: "LEFT JOIN",
			prompt:
				"Zeige alle Projekte mit dem Namen der zugehörigen Abteilung (auch wenn NULL).",
			hint: "SELECT p.Titel, a.Name FROM Projekte p LEFT JOIN Abteilungen a ON p.AbtID = a.AbtID;",
			solution:
				"SELECT p.Titel, a.Name FROM Projekte p LEFT JOIN Abteilungen a ON p.AbtID = a.AbtID;",
			verify: (r) => r.type === "select" && r.rows.length === 5,
		},
		{
			id: 7,
			level: "Stufe 2",
			title: "GROUP BY + HAVING",
			prompt: "Abteilungen mit einem Durchschnittsgehalt über 5000.",
			hint: "SELECT Abteilung, AVG(Gehalt) FROM Mitarbeiter GROUP BY Abteilung HAVING AVG(Gehalt) > 5000;",
			solution:
				"SELECT Abteilung, AVG(Gehalt) FROM Mitarbeiter GROUP BY Abteilung HAVING AVG(Gehalt) > 5000;",
			verify: (r) =>
				r.type === "select" &&
				r.rows.length >= 1 &&
				r.rows.every((x) => x["AVG(Gehalt)"] > 5000),
		},
		{
			id: 8,
			level: "Stufe 2",
			title: "String-Funktionen",
			prompt:
				"Zeige alle Mitarbeiter mit Namen in Großbuchstaben und der Namenslänge.",
			hint: "SELECT UPPER(Name) AS Name, LENGTH(Name) AS Laenge FROM Mitarbeiter;",
			solution:
				"SELECT UPPER(Name) AS Name, LENGTH(Name) AS Laenge FROM Mitarbeiter;",
			verify: (r) =>
				r.type === "select" &&
				r.rows.length === 10 &&
				r.rows[0]["Name"] === r.rows[0]["Name"].toUpperCase(),
		},

		// ---------- Stufe 3 ----------
		{
			id: 9,
			level: "Stufe 3",
			title: "Subquery (skalar)",
			prompt: "Zeige Mitarbeiter, deren Gehalt über dem Durchschnitt liegt.",
			hint: "SELECT Name, Gehalt FROM Mitarbeiter WHERE Gehalt > (SELECT AVG(Gehalt) FROM Mitarbeiter);",
			solution:
				"SELECT Name, Gehalt FROM Mitarbeiter WHERE Gehalt > (SELECT AVG(Gehalt) FROM Mitarbeiter);",
			verify: (r) =>
				r.type === "select" &&
				r.rows.length >= 1 &&
				r.rows.every((x) => x["Gehalt"] > 4990),
		},
		{
			id: 10,
			level: "Stufe 3",
			title: "Subquery mit IN",
			prompt:
				"Zeige Mitarbeiter, die in Berlin arbeiten (Subquery auf Abteilungen-Standort).",
			hint: "SELECT Name FROM Mitarbeiter WHERE AbtID IN (SELECT AbtID FROM Abteilungen WHERE Standort = 'Berlin');",
			solution:
				"SELECT Name FROM Mitarbeiter WHERE AbtID IN (SELECT AbtID FROM Abteilungen WHERE Standort = 'Berlin');",
			verify: (r) => r.type === "select" && r.rows.length >= 1,
		},
		{
			id: 11,
			level: "Stufe 3",
			title: "Transaktion (COMMIT)",
			prompt:
				"Starte eine Transaktion, erhöhe das Gehalt aller IT-Mitarbeiter um 100 und committe die Änderung.",
			hint: "BEGIN; UPDATE Mitarbeiter SET Gehalt = Gehalt + 100 WHERE Abteilung = 'IT'; COMMIT;",
			solution:
				"BEGIN;UPDATE Mitarbeiter SET Gehalt = Gehalt + 100 WHERE Abteilung = 'IT';COMMIT;",
			verify: (r) => r.action === "COMMIT" && raisedItSalaries(r, 100),
		},
		{
			id: 12,
			level: "Stufe 3",
			title: "Transaktion (ROLLBACK)",
			prompt:
				"Demonstriere einen Rollback: BEGIN, erhöhe IT-Geister um 1000, dann ROLLBACK.",
			hint: "BEGIN; UPDATE Mitarbeiter SET Gehalt = Gehalt + 1000 WHERE Abteilung = 'IT'; ROLLBACK;",
			solution:
				"BEGIN;UPDATE Mitarbeiter SET Gehalt = Gehalt + 1000 WHERE Abteilung = 'IT';ROLLBACK;",
			verify: (r) => r.action === "ROLLBACK" && raisedItSalaries(r, 1000),
		},
		{
			id: 13,
			level: "Stufe 2",
			title: "3-Wege-JOIN",
			prompt:
				"Welche Mitarbeiter arbeiten an welchen Projekten? Liste Name + Projekttitel.",
			hint: "SELECT m.Name, p.Titel FROM Mitarbeiter m INNER JOIN Zuordnungen z ON m.ID = z.MitarbeiterID INNER JOIN Projekte p ON z.ProjektID = p.ProjektID;",
			solution:
				"SELECT m.Name, p.Titel FROM Mitarbeiter m INNER JOIN Zuordnungen z ON m.ID = z.MitarbeiterID INNER JOIN Projekte p ON z.ProjektID = p.ProjektID;",
			verify: (r) =>
				r.type === "select" &&
				r.rows.length === 9 &&
				(r.rows[0]["Titel"] != null || r.rows[0]["Projekte.Titel"] != null),
		},
		{
			id: 14,
			level: "Stufe 2",
			title: "GROUP BY + COUNT (mehrere Spalten)",
			prompt:
				"Wie viele Projekte hat jede Abteilung? Liste Abteilungsname + Anzahl.",
			hint: "SELECT a.Name, COUNT(p.ProjektID) FROM Abteilungen a LEFT JOIN Projekte p ON a.AbtID = p.AbtID GROUP BY a.Name;",
			solution:
				"SELECT a.Name, COUNT(p.ProjektID) FROM Abteilungen a LEFT JOIN Projekte p ON a.AbtID = p.AbtID GROUP BY a.Name;",
			verify: (r) => {
				if (r.type !== "select") return false;
				const key = Object.keys(r.rows[0] || {}).find((k) =>
					k.startsWith("COUNT("),
				);
				return (
					r.rows.some(
						(x) => x.Name === "IT" || x["Abteilungen.Name"] === "IT",
					) &&
					key &&
					r.rows.find((x) => x.Name === "IT" || x["Abteilungen.Name"] === "IT")[
						key
					] === 2
				);
			},
		},
		{
			id: 15,
			level: "Stufe 3",
			title: "Subquery IN (skalar)",
			prompt:
				"Welche Mitarbeiter arbeiten an Projekten mit Budget über 100000?",
			hint: "SELECT Name FROM Mitarbeiter WHERE ID IN (SELECT MitarbeiterID FROM Zuordnungen WHERE ProjektID IN (SELECT ProjektID FROM Projekte WHERE Budget > 100000));",
			solution:
				"SELECT Name FROM Mitarbeiter WHERE ID IN (SELECT MitarbeiterID FROM Zuordnungen WHERE ProjektID IN (SELECT ProjektID FROM Projekte WHERE Budget > 100000));",
			verify: (r) =>
				r.type === "select" &&
				r.rows.length >= 1 &&
				!r.rows.some((x) => x.Name === "Hannes Schulz"),
		},
		{
			id: 16,
			level: "Stufe 3",
			title: "Subquery im WHERE (skalarer Vergleich)",
			prompt:
				"Welche Projekte haben ein Budget über dem Durchschnitt aller Projekte?",
			hint: "SELECT Titel, Budget FROM Projekte WHERE Budget > (SELECT AVG(Budget) FROM Projekte);",
			solution:
				"SELECT Titel, Budget FROM Projekte WHERE Budget > (SELECT AVG(Budget) FROM Projekte);",
			verify: (r) =>
				r.type === "select" &&
				r.rows.length >= 1 &&
				r.rows.every((x) => x.Budget >= 69000),
		},
		{
			id: 17,
			level: "Stufe 2",
			title: "CONCAT – Strings zusammenfügen",
			prompt:
				"Erzeuge eine Spalte 'Voller_Name' durch Verknüpfung von Name + ' (' + Abteilung + ')'.",
			hint: "SELECT CONCAT(Name, ' (', Abteilung, ')') AS Voller_Name FROM Mitarbeiter;",
			solution:
				"SELECT CONCAT(Name, ' (', Abteilung, ')') AS Voller_Name FROM Mitarbeiter;",
			verify: (r) =>
				r.type === "select" &&
				r.rows.length === 10 &&
				r.rows[0]["Voller_Name"].includes("("),
		},
		{
			id: 18,
			level: "Stufe 1",
			title: "INSERT – neuen Mitarbeiter anlegen",
			prompt:
				"Lege einen neuen Mitarbeiter an: ID=11, Name='Klaus Berg', Abteilung='IT', Gehalt=5000, Eintritt='2024-01-15'.",
			hint: "INSERT INTO Mitarbeiter (ID, Name, Abteilung, Gehalt, Eintritt) VALUES (11, 'Klaus Berg', 'IT', 5000, '2024-01-15');",
			solution:
				"INSERT INTO Mitarbeiter (ID, Name, Abteilung, Gehalt, Eintritt) VALUES (11, 'Klaus Berg', 'IT', 5000, '2024-01-15');",
			verify: (r) => r.type === "dml" && !r.error,
		},
		{
			id: 19,
			level: "Stufe 1",
			title: "INSERT ohne Spaltenliste (alle Felder)",
			prompt:
				"Lege einen weiteren Mitarbeiter mit allen Spalten an: 12, 'Lisa Meier', 3 (HR), 4800, '2024-02-01'.",
			hint: "INSERT INTO Mitarbeiter VALUES (12, 'Lisa Meier', 3, 'HR', 4800, '2024-02-01');",
			solution:
				"INSERT INTO Mitarbeiter VALUES (12, 'Lisa Meier', 3, 'HR', 4800, '2024-02-01');",
			verify: (r) =>
				r.type === "dml" &&
				!r.error &&
				(r.rows === 11 || r.message.includes("1")),
		},
		{
			id: 20,
			level: "Stufe 1",
			title: "Multi-row INSERT",
			prompt:
				"Füge zwei neue Mitarbeiter in EINER Anweisung ein: (13, 'Tom Schwarz', 'IT', 4500) und (14, 'Sara Weiß', 'Vertrieb', 4200).",
			hint: "INSERT INTO Mitarbeiter (ID, Name, Abteilung, Gehalt) VALUES (13, 'Tom Schwarz', 'IT', 4500), (14, 'Sara Weiß', 'Vertrieb', 4200);",
			solution:
				"INSERT INTO Mitarbeiter (ID, Name, Abteilung, Gehalt) VALUES (13, 'Tom Schwarz', 'IT', 4500), (14, 'Sara Weiß', 'Vertrieb', 4200);",
			verify: (r) => r.type === "dml" && !r.error && r.message.includes("2"),
		},
		{
			id: 21,
			level: "Stufe 2",
			title: "UNION – Abteilungen zusammenführen",
			prompt:
				"Liste alle Mitarbeiter-Namen aus IT und HR in EINER Ergebnisliste (Duplikate egal).",
			hint: "SELECT Name FROM Mitarbeiter WHERE Abteilung = 'IT' UNION ALL SELECT Name FROM Mitarbeiter WHERE Abteilung = 'HR';",
			solution:
				"SELECT Name FROM Mitarbeiter WHERE Abteilung = 'IT' UNION ALL SELECT Name FROM Mitarbeiter WHERE Abteilung = 'HR';",
			verify: (r) => r.type === "select" && r.rows.length === 6,
		},
		{
			id: 22,
			level: "Stufe 2",
			title: "INTERSECT – Wer arbeitet in Berlin UND hat Projekte?",
			prompt:
				"Finde Mitarbeiter-IDs, die in Berlin arbeiten UND in Zuordnungen vorkommen.",
			hint: "SELECT AbtID FROM Abteilungen WHERE Standort = 'Berlin' INTERSECT SELECT MitarbeiterID FROM Zuordnungen;",
			solution:
				"SELECT AbtID FROM Abteilungen WHERE Standort = 'Berlin' INTERSECT SELECT MitarbeiterID FROM Zuordnungen;",
			verify: (r) =>
				r.type === "select" &&
				r.rows.length >= 1 &&
				r.rows[0][r.columns[0]] != null,
		},
		{
			id: 23,
			level: "Stufe 3",
			title: "EXISTS – Gibt es überhaupt Zuordnungen?",
			prompt:
				"Welche Mitarbeiter haben Gehalt > 4000 und existieren überhaupt Zuordnungen?",
			hint: "SELECT Name FROM Mitarbeiter WHERE Gehalt > 4000 AND EXISTS (SELECT * FROM Zuordnungen);",
			solution:
				"SELECT Name FROM Mitarbeiter WHERE Gehalt > 4000 AND EXISTS (SELECT * FROM Zuordnungen);",
			verify: (r) => r.type === "select" && r.rows.length >= 5,
		},
		{
			id: 24,
			level: "Stufe 3",
			title: "NOT EXISTS – Niemand zugeordnet?",
			prompt: "Welche Mitarbeiter mit Gehalt unter 4000 UND keine Zuordnungen?",
			hint: "SELECT Name FROM Mitarbeiter WHERE Gehalt < 4000 AND NOT EXISTS (SELECT * FROM Zuordnungen);",
			solution:
				"SELECT Name FROM Mitarbeiter WHERE Gehalt < 4000 AND NOT EXISTS (SELECT * FROM Zuordnungen);",
			verify: (r) => r.type === "select" && r.rows.length === 0,
		},
		{
			id: 25,
			level: "Stufe 2",
			title: "CASE WHEN – Gehaltsstufe klassifizieren",
			prompt:
				"Klassifiziere Mitarbeiter nach Gehalt: >=5500 = 'Senior', >=4500 = 'Mid', sonst 'Junior'. Zeige Name + Stufe.",
			hint: "SELECT Name, CASE WHEN Gehalt >= 5500 THEN 'Senior' WHEN Gehalt >= 4500 THEN 'Mid' ELSE 'Junior' END AS Stufe FROM Mitarbeiter;",
			solution:
				"SELECT Name, CASE WHEN Gehalt >= 5500 THEN 'Senior' WHEN Gehalt >= 4500 THEN 'Mid' ELSE 'Junior' END AS Stufe FROM Mitarbeiter;",
			verify: (r) => {
				if (r.type !== "select") return false;
				const senior = r.rows.filter((x) => x.Stufe === "Senior").length;
				const mid = r.rows.filter((x) => x.Stufe === "Mid").length;
				const junior = r.rows.filter((x) => x.Stufe === "Junior").length;
				return senior + mid + junior === 10 && senior >= 3 && mid >= 3;
			},
		},
		{
			id: 26,
			level: "Stufe 3",
			title: "CASE WHEN + GROUP BY – Abteilungs-Buckets",
			prompt:
				"Zähle Mitarbeiter pro Abteilungs-Bucket: Gehalt-Durchschnitt >=5000 = 'HighPay', sonst 'StandardPay'.",
			hint: "SELECT CASE WHEN AVG(Gehalt) >= 5000 THEN 'HighPay' ELSE 'StandardPay' END AS Bucket, COUNT(*) FROM Mitarbeiter GROUP BY Abteilung;",
			solution:
				"SELECT CASE WHEN AVG(Gehalt) >= 5000 THEN 'HighPay' ELSE 'StandardPay' END AS Bucket, COUNT(*) FROM Mitarbeiter GROUP BY Abteilung;",
			verify: (r) => {
				if (r.type !== "select") return false;
				return (
					r.rows.length === 4 && r.rows.some((x) => x.Bucket === "HighPay")
				);
			},
		},
		{
			id: 27,
			level: "Stufe 3",
			title: "EXCEPT – Wer ist KEIN Projektleiter?",
			prompt:
				"Welche Mitarbeiter-IDs kommen in Mitarbeiter vor, aber NICHT in Zuordnungen?",
			hint: "SELECT ID FROM Mitarbeiter EXCEPT SELECT MitarbeiterID FROM Zuordnungen;",
			solution:
				"SELECT ID FROM Mitarbeiter EXCEPT SELECT MitarbeiterID FROM Zuordnungen;",
			verify: (r) => r.type === "select" && r.rows.length >= 1,
		},
		{
			id: 28,
			level: "Stufe 3",
			title: "Komplex: JOIN + Aggregation + CASE",
			prompt:
				"Pro Abteilung: Anzahl Mitarbeiter + Gesamtgehalt. Beschrifte das Gesamtgehalt: >= 15000 = 'big', sonst 'small'.",
			hint: "SELECT Abteilung, COUNT(*) AS Anzahl, SUM(Gehalt) AS Total, CASE WHEN SUM(Gehalt) >= 15000 THEN 'big' ELSE 'small' END AS Size FROM Mitarbeiter GROUP BY Abteilung;",
			solution:
				"SELECT Abteilung, COUNT(*) AS Anzahl, SUM(Gehalt) AS Total, CASE WHEN SUM(Gehalt) >= 15000 THEN 'big' ELSE 'small' END AS Size FROM Mitarbeiter GROUP BY Abteilung;",
			verify: (r) => {
				if (r.type !== "select") return false;
				if (r.rows.length !== 4) return false;
				return r.rows.every((x) => x.Anzahl > 0 && x.Size !== undefined);
			},
		},
	];

	/* ===========================================================
	 *  UI
	 * =========================================================== */
	function renderSchema() {
		const target = document.getElementById("schemaExplorer");
		if (!target) return;
		target.innerHTML = Object.entries(db)
			.map(([tname, t]) => {
				const cols = t.columns
					.map((c) => {
						const flags = [];
						if (c.pk) flags.push("PK");
						return `<div class="flex items-center justify-between py-1 px-2 rounded hover:bg-dark-bg/60">
          <span class="font-mono text-xs text-slate-300">${c.name}</span>
          <span class="flex items-center gap-1">
            <span class="text-[10px] text-dark-muted">${c.type}</span>
            ${flags.map((f) => `<span class="text-[9px] bg-dark-accent/15 text-dark-accent px-1 rounded">${f}</span>`).join("")}
          </span>
        </div>`;
					})
					.join("");
				return `<div class="bg-dark-card border border-dark-border rounded-xl p-3">
        <div class="flex items-center gap-2 mb-2">
          <i data-lucide="table-2" class="w-4 h-4 text-dark-accent"></i>
          <span class="font-bold text-white text-sm font-mono">${tname}</span>
          <span class="text-[10px] text-dark-muted ml-auto">${t.rows.length} Zeilen</span>
        </div>
        <div class="space-y-0.5">${cols}</div>
      </div>`;
			})
			.join("");
		if (window.lucide) lucide.createIcons();
	}

	function renderResult(res) {
		const out = document.getElementById("resultTable");
		if (!out) return;
		if (res.error) {
			out.innerHTML = `<div class="text-red-400 font-mono text-xs p-4 bg-red-500/10 border border-red-500/30 rounded-lg">⚠ ${res.error}</div>`;
			return;
		}
		if (res.type === "select") {
			if (!res.rows.length) {
				out.innerHTML = `<div class="text-dark-muted text-xs p-4 bg-dark-card border border-dark-border rounded-lg font-mono">(0 Zeilen)</div>`;
				return;
			}
			const head = res.columns
				.map(
					(c) =>
						`<th class="px-3 py-2 text-left text-[10px] uppercase tracking-wider text-dark-muted font-mono border-b border-dark-border">${c}</th>`,
				)
				.join("");
			const body = res.rows
				.map(
					(r) =>
						`<tr>${res.columns
							.map((c) => {
								const v = r[c];
								return `<td class="px-3 py-1.5 font-mono text-xs text-slate-300 border-b border-dark-border/50">${v == null ? "<span class='text-dark-muted'>NULL</span>" : v}</td>`;
							})
							.join("")}</tr>`,
				)
				.join("");
			out.innerHTML = `
        <div class="overflow-x-auto rounded-lg border border-dark-border">
          <table class="w-full"><thead class="bg-dark-bg/80"><tr>${head}</tr></thead><tbody>${body}</tbody></table>
        </div>
        <div class="text-[10px] text-dark-muted mt-2 font-mono">${res.rows.length} Zeile(n) · ${res.columns.length} Spalte(n)</div>`;
			return;
		}
		if (res.type === "dml" || res.type === "ddl" || res.type === "tx") {
			out.innerHTML = `<div class="text-emerald-400 font-mono text-xs p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-lg">✓ ${res.message}</div>`;
			return;
		}
		out.innerHTML = `<pre class="text-xs text-slate-300 font-mono whitespace-pre-wrap">${JSON.stringify(res, null, 2)}</pre>`;
	}

	/* ===========================================================
	 *  Game-Logik
	 * =========================================================== */
	let xp = 0,
		streak = 0,
		currentTaskIdx = 0;
	function setXp(v) {
		xp = Math.max(0, v);
		document.getElementById("xpBadge").textContent = `${xp} XP`;
	}
	function setStreak(v) {
		streak = Math.max(0, v);
		document.getElementById("streakBadge").textContent = `🔥 ${streak}`;
	}
	function showTask(idx) {
		if (idx < 0 || idx >= TASKS.length) return;
		currentTaskIdx = idx;
		const t = TASKS[idx];
		document.getElementById("taskLevel").textContent = t.level;
		document.getElementById("taskTitle").textContent = t.title;
		document.getElementById("taskPrompt").textContent = t.prompt;
		document.getElementById("taskCounter").textContent =
			`${idx + 1} / ${TASKS.length}`;
		document.getElementById("editor").value = "";
		document.getElementById("resultTable").innerHTML =
			`<div class="text-dark-muted text-xs font-mono p-3">Tipp: SQL hier eingeben und "Ausführen" drücken.</div>`;
		document.getElementById("feedback").innerHTML = "";
		setNextPulse(false);
	}
	function normalize(q) {
		return stripLineComments(q)
			.replace(/\s+/g, " ")
			.trim()
			.replace(/;$/, "")
			.trim();
	}
	// Bewertet wird die letzte Anweisung, die etwas geändert hat, sonst die
	// letzte Abfrage. Ein SELECT zur Kontrolle danach stört also nicht.
	function gradedResult(results) {
		const changing = results.filter(
			(r) => r.type === "dml" || r.type === "ddl" || r.before,
		);
		return (changing.length ? changing : results).slice(-1)[0];
	}
	function checkAnswer() {
		const userQ = normalize(document.getElementById("editor").value);
		if (!userQ) return;
		const t = TASKS[currentTaskIdx];
		let results;
		try {
			results = executeAll(userQ);
		} catch (e) {
			results = [{ error: e.message }];
		}
		const res = results[results.length - 1];
		renderResult(res);
		const fb = document.getElementById("feedback");
		const ok = !res.error && t.verify(gradedResult(results));
		if (ok) {
			setXp(xp + 10);
			setStreak(streak + 1);
			const lastTask = currentTaskIdx >= TASKS.length - 1;
			fb.innerHTML = `<div class="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3 text-sm">
        <div class="text-emerald-400 font-bold mb-1">✓ Richtig! +10 XP</div>
        <div class="text-dark-muted text-xs">Streak: ${streak} in Folge.${lastTask ? " · Alle Aufgaben gelöst!" : ' · Klicke "Weiter" für die nächste Aufgabe.'}</div>
      </div>`;
			if (window.confetti && Math.random() < 0.4) {
				try {
					window.confetti({
						particleCount: 60,
						spread: 70,
						origin: { y: 0.6 },
					});
				} catch (e) {}
			}
			setNextPulse(true);
		} else {
			setStreak(0);
			fb.innerHTML = `<div class="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-sm">
        <div class="text-red-400 font-bold mb-1">✗ Noch nicht richtig.</div>
        <div class="text-dark-muted text-xs mb-2">Tipp: <code class="font-mono text-amber-300">${t.hint}</code></div>
        <details class="text-xs text-dark-muted">
          <summary class="cursor-pointer hover:text-white">Lösung anzeigen</summary>
          <pre class="font-mono text-emerald-300 mt-2 whitespace-pre-wrap">${t.solution}</pre>
        </details>
      </div>`;
		}
		renderSchema();
	}

	function setNextPulse(on) {
		const btn = document.getElementById("btnNext");
		if (!btn) return;
		if (on) {
			btn.classList.add("sql-next-pulse");
			btn.innerHTML =
				'<i data-lucide="check" class="w-3 h-3 inline mr-1"></i> Weiter';
		} else {
			btn.classList.remove("sql-next-pulse");
			btn.innerHTML =
				'Weiter <i data-lucide="chevron-right" class="w-3 h-3 inline"></i>';
		}
		if (window.lucide) lucide.createIcons();
	}

	function nextTask() {
		setNextPulse(false);
		if (currentTaskIdx < TASKS.length - 1) showTask(currentTaskIdx + 1);
		else showTask(0);
	}
	function prevTask() {
		setNextPulse(false);
		if (currentTaskIdx > 0) showTask(currentTaskIdx - 1);
	}
	function resetDb() {
		reset();
		renderSchema();
		document.getElementById("resultTable").innerHTML =
			`<div class="text-dark-muted text-xs font-mono p-3">Datenbank zurückgesetzt.</div>`;
		document.getElementById("feedback").innerHTML = "";
	}

	function init() {
		reset();
		setXp(0);
		setStreak(0);
		showTask(0);
		renderSchema();
		document.getElementById("btnRun").addEventListener("click", checkAnswer);
		document.getElementById("btnNext").addEventListener("click", nextTask);
		document.getElementById("btnPrev").addEventListener("click", prevTask);
		document.getElementById("btnReset").addEventListener("click", resetDb);
		document.getElementById("editor").addEventListener("keydown", (e) => {
			if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
				e.preventDefault();
				checkAnswer();
			}
		});
	}

	function selfTest() {
		reset();
		const results = [];
		for (const t of TASKS) {
			reset();
			let ok = true;
			try {
				const res = execute(t.solution);
				ok = !res.error && t.verify(res);
			} catch (e) {
				ok = false;
			}
			results.push({ id: t.id, ok });
		}
		const pass = results.filter((r) => r.ok).length;
		console.log(`SQL-SelfTest: ${pass}/${results.length}`);
		results.filter((r) => !r.ok).forEach((r) => console.log("FAIL", r.id));
		return pass === results.length;
	}

	if (typeof window === "undefined") module.exports = { execute, selfTest };
	window.SQL = { init, execute, resetDb, selfTest, getDb: snapshot };
	if (document.readyState === "loading")
		document.addEventListener("DOMContentLoaded", init);
	else init();
})();
