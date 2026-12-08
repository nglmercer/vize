use crate::compile_script::typescript::transform_tsx_to_automatic_js;

#[test]
fn test_transform_tsx_to_automatic_js_imports_runtime_and_lowers_children() {
    let result = transform_tsx_to_automatic_js(
        "const view = (label: string) => <section class=\"card\">{label}<b /></section>;",
        "@example/plugin-ui",
    );
    assert_eq!(
        result.as_str(),
        r#"import { jsx as _jsx, jsxs as _jsxs } from "@example/plugin-ui/jsx-runtime";
const view = (label) => /* @__PURE__ */ _jsxs("section", {
  class: "card",
  children: [label, /* @__PURE__ */ _jsx("b", {})]
});
"#
    );
}
