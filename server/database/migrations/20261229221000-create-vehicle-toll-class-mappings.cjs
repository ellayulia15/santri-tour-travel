"use strict";

const vehicleClasses = ["I", "II", "III", "IV", "V"];

const timestampColumns = (Sequelize) => ({
  created_at: {
    type: Sequelize.DATE,
    allowNull: false,
    defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
  },
  updated_at: {
    type: Sequelize.DATE,
    allowNull: false,
    defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
  },
});

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      await queryInterface.createTable(
        "vehicle_toll_class_mappings",
        {
          id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            defaultValue: Sequelize.literal("gen_random_uuid()"),
          },
          vehicle_type_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: "vehicle_types", key: "id" },
            onUpdate: "CASCADE",
            onDelete: "RESTRICT",
          },
          vehicle_class: {
            type: Sequelize.ENUM(...vehicleClasses),
            allowNull: false,
          },
          is_active: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true,
          },
          ...timestampColumns(Sequelize),
        },
        { transaction },
      );
      await queryInterface.addIndex(
        "vehicle_toll_class_mappings",
        ["vehicle_type_id"],
        {
          name: "vehicle_toll_class_mappings_active_vehicle_type_uq",
          unique: true,
          where: { is_active: true },
          transaction,
        },
      );
      await queryInterface.addIndex(
        "vehicle_toll_class_mappings",
        ["vehicle_class"],
        { name: "vehicle_toll_class_mappings_class_idx", transaction },
      );
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      await queryInterface.dropTable("vehicle_toll_class_mappings", {
        transaction,
      });
      await queryInterface.sequelize.query(
        'DROP TYPE IF EXISTS "enum_vehicle_toll_class_mappings_vehicle_class"',
        { transaction },
      );
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
