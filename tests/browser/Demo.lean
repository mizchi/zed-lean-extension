import Lean.Widget.Commands
import Lean.Elab.Command
import ProofWidgets.Component.HtmlDisplay

/-! Exercise loading a widget module and its props, interactive expressions and lazy trace nodes. -/
open Lean

@[widget_module]
def counter : Widget.Module where
  javascript := "
    import * as React from 'react';
    export default function Counter({ initial }) {
      const [clicks, setClicks] = React.useState(0);
      return React.createElement('button', { onClick: () => setClicks(clicks + 1) }, 'Count ' + (initial + clicks));
    }"

structure CounterProps where
  initial : Nat
  deriving Server.RpcEncodable

#widget counter with { initial := 3 : CounterProps }

open ProofWidgets Lean Server Elab in
#html (do
  let expr ← Term.elabTerm (← ``(1 + 3)) (mkConst ``Nat)
  Term.synthesizeSyntheticMVarsNoPostponing
  let saved ← ExprWithCtx.save (← instantiateMVars expr)
  return jsx%{<details><summary>Library widget</summary>
    <strong>ProofWidgets rendered this</strong><InteractiveExpr expr={← WithRpcRef.mk saved}/>
    </details>}
  : Term.TermElabM ProofWidgets.Html)

set_option trace.Meta.debug true in
run_meta do
  withTraceNode `Meta.debug (fun _ => return "Parent trace") do
    trace[Meta.debug] "Expanded trace child"

example (n : Nat) : n = n := by
  rfl
