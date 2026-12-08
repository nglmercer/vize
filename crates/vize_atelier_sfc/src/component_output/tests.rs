#[test]
fn embedding_compile_binds_an_inline_default_export_before_metadata() {
    let source = "export default { name: 'Plain' }\n";
    let shape = crate::module_shape::analyze_module_shape(source).expect("shape");
    let assembly = crate::component_output::assemble_sfc_component_output_with_shape(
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
fn assembly_appends_metadata_to_an_existing_sfc_main_default_export() {
    let source = "const _sfc_main = { name: 'Plain' };\nexport default _sfc_main;\n";
    let assembly = crate::component_output::assemble_sfc_component_output(source, Some("abc123"))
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
    let assembly = crate::component_output::assemble_sfc_component_output(source, Some("abc123"))
        .expect("assemble");

    assert!(!assembly.exports_component);
    assert_eq!(assembly.code, source);
}
