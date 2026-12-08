use super::compile_sfc_for_embedding;
use crate::{SfcCompileOptions, parse_sfc};

#[test]
fn embedding_compile_adds_scoped_metadata_outside_the_component_object() {
    let source = r#"<script setup>
const message = 'hello'
</script>
<template><p>{{ message }}</p></template>
<style scoped>p { color: red; }</style>
"#;
    let mut parse_options = crate::SfcParseOptions::default();
    parse_options.filename = "src/Embedded.vue".into();

    let descriptor = parse_sfc(source, parse_options).expect("parse embedded SFC");
    let result = compile_sfc_for_embedding(&descriptor, SfcCompileOptions::default())
        .expect("compile embedded SFC");

    assert!(crate::is_plain_javascript(&result.code));
    assert!(result.has_scoped_style);
    assert!(result.exports_component);
    let scope_id = result.scope_id.expect("scoped compile has a scope id");
    assert_eq!(
        scope_id,
        crate::generate_bundler_scope_id("src/Embedded.vue", None, false, Some(source)),
        "scope id must come from the descriptor filename rather than anonymous.vue"
    );
    let metadata = format!("data-v-{scope_id}");
    assert!(
        result.code.contains("_sfc_main.__scopeId = \"data-v-"),
        "component module is missing runtime scoped metadata outside the object:\n{}",
        result.code
    );
    assert!(
        result.code.contains(&metadata),
        "component module does not use the reported scope id:\n{}",
        result.code
    );
    assert!(
        result
            .css
            .as_deref()
            .is_some_and(|css| css.contains(&metadata)),
        "CSS does not use the same scope id:\n{:?}",
        result.css
    );
}

#[test]
fn embedding_compile_binds_an_inline_default_export_before_metadata() {
    let source = "export default { name: 'Plain' }\n";
    let shape = crate::module_shape::analyze_module_shape(source).expect("shape");
    let assembly = crate::module_shape::assemble_sfc_component_output_with_shape(
        source,
        &shape,
        Some("abc123"),
    )
    .expect("assemble");

    assert!(crate::is_plain_javascript(&assembly.code));
    assert!(assembly.exports_component);
    assert!(
        assembly.code.starts_with("const _sfc_main ="),
        "default export was not bound:\n{}",
        assembly.code
    );
    assert!(
        assembly
            .code
            .contains("_sfc_main.__scopeId = \"data-v-abc123\";"),
        "metadata was not attached:\n{}",
        assembly.code
    );
    assert!(
        assembly.code.ends_with("export default _sfc_main;"),
        "component default export missing:\n{}",
        assembly.code
    );
}

#[test]
fn embedding_compile_wraps_a_template_only_render_export() {
    let source = "<template><p>hello</p></template>\n";
    let options = SfcCompileOptions::default();
    let descriptor = parse_sfc(source, options.parse.clone()).expect("parse template-only SFC");
    let result =
        compile_sfc_for_embedding(&descriptor, options).expect("compile template-only SFC");

    assert!(crate::is_plain_javascript(&result.code));
    assert!(result.exports_component);
    assert!(
        result.code.contains("const _sfc_main = { render"),
        "template-only render was not wrapped:\n{}",
        result.code
    );
    assert!(
        result.code.contains("export default _sfc_main"),
        "template-only component default export missing:\n{}",
        result.code
    );
}

#[test]
fn assembly_appends_metadata_to_an_existing_sfc_main_default_export() {
    let source = "const _sfc_main = { name: 'Plain' };\nexport default _sfc_main;\n";
    let assembly = crate::module_shape::assemble_sfc_component_output(source, Some("abc123"))
        .expect("assemble");

    assert!(crate::is_plain_javascript(&assembly.code));
    assert!(assembly.exports_component);
    assert!(assembly.code.contains("export default _sfc_main;"));
    assert!(
        assembly
            .code
            .contains("_sfc_main.__scopeId = \"data-v-abc123\";"),
        "metadata was not appended after the existing export:\n{}",
        assembly.code
    );
}

#[test]
fn assembly_leaves_a_conflicting_user_sfc_main_binding_untouched() {
    let source = "const _sfc_main = 'user';\nexport default { name: 'Plain' };\n";
    let assembly = crate::module_shape::assemble_sfc_component_output(source, Some("abc123"))
        .expect("assemble");

    assert!(!assembly.exports_component);
    assert_eq!(assembly.code, source);
}

#[test]
fn embedding_compile_leaves_tsx_for_the_host_automatic_runtime_transform() {
    let source = r#"<script setup lang="tsx">
const Message = () => <p>hello</p>
</script>
<template><Message /></template>
"#;
    let options = SfcCompileOptions::default();
    let descriptor = parse_sfc(source, options.parse.clone()).expect("parse tsx SFC");
    let result = compile_sfc_for_embedding(&descriptor, options).expect("compile tsx SFC");

    assert!(result.exports_component);
    assert!(
        result.code.contains('<'),
        "TSX did not survive for the host transform"
    );
    let lowered = crate::transform_tsx_to_automatic_js(&result.code, "@tiktools/plugin-ui");
    assert!(
        crate::is_plain_javascript(&lowered),
        "automatic-runtime TSX transform did not produce plain JavaScript:\n{lowered}"
    );
    assert!(lowered.contains("@tiktools/plugin-ui/jsx-runtime"));
}
