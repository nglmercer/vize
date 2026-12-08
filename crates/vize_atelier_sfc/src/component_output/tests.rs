#[test]
fn assembly_binds_an_inline_default_export_before_metadata() {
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
    assert_eq!(
        assembly.code,
        "const _sfc_main = { name: 'Plain' }\n\n_sfc_main.__scopeId = \"data-v-abc123\";\nexport default _sfc_main;"
    );
}

#[test]
fn assembly_appends_metadata_to_an_existing_sfc_main_default_export() {
    let source = "const _sfc_main = { name: 'Plain' };\nexport default _sfc_main;\n";
    let assembly = crate::component_output::assemble_sfc_component_output(source, Some("abc123"))
        .expect("assemble");

    assert!(crate::is_plain_javascript(&assembly.code));
    assert!(assembly.exports_component);
    assert_eq!(
        assembly.code,
        "const _sfc_main = { name: 'Plain' };\nexport default _sfc_main;\n\n_sfc_main.__scopeId = \"data-v-abc123\";"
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
